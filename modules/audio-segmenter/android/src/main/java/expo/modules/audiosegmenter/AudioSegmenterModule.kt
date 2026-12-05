package expo.modules.audiosegmenter

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Frecuencia de salida: la que acepta el reconocimiento de voz desde archivo. */
private const val RATE = 16000
/** Ventanas de 30 ms para detectar voz y silencio. */
private const val FRAME = 480
private const val MIN_SILENCE_FRAMES = 13 // ~400 ms de silencio cierra una frase
private const val MIN_SEGMENT_FRAMES = 20 // < 0,6 s se descarta
private const val MAX_SEGMENT_FRAMES = 400 // 12 s como máximo por frase
private const val PAD_FRAMES = 6 // ~180 ms de margen a cada lado

/**
 * Convierte el audio de un video (archivo o URL, p. ej. WebM de Wikimedia Commons) a PCM
 * 16 kHz mono con los decodificadores del sistema (MediaExtractor/MediaCodec), lo separa en
 * frases según los silencios y guarda cada frase como WAV para transcribirla.
 */
class AudioSegmenterModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AudioSegmenter")
    Events("onProgress")

    /**
     * Procesa solo [startS, startS + lengthS] (salta con seek; con WebM y servidores con Range
     * no descarga lo anterior). Devuelve las frases y si se llegó al final del audio.
     */
    AsyncFunction("segmentRange") { url: String, startS: Double, lengthS: Double ->
      val context = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "Sin contexto de Android", null)
      val decoded = decodeToMono16k(url, startS, lengthS) { p ->
        sendEvent("onProgress", mapOf("progress" to p))
      }
      val offsetMs = decoded.startUs / 1000.0
      val dir = File(context.cacheDir, "segments_${System.currentTimeMillis()}").apply { mkdirs() }
      val segments = findSegments(decoded.pcm).mapIndexed { i, (start, end) ->
        val file = File(dir, "seg_$i.wav")
        writeWav(file, decoded.pcm, start, end)
        mapOf(
          "uri" to "file://${file.absolutePath}",
          "startMs" to offsetMs + start * 1000.0 / RATE,
          "endMs" to offsetMs + end * 1000.0 / RATE,
        )
      }
      mapOf("segments" to segments, "end" to decoded.reachedEnd)
    }

    /**
     * Descarga el video a la caché (una vez) para leer su audio desde el teléfono: leerlo
     * directo por HTTP con MediaExtractor se quedaba colgado en algunas redes móviles.
     */
    AsyncFunction("download") { url: String ->
      val context = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "Sin contexto de Android", null)
      val dir = File(context.cacheDir, "media").apply { mkdirs() }
      val file = File(dir, "v_${Integer.toHexString(url.hashCode())}.media")
      if (file.exists() && file.length() > 0) return@AsyncFunction "file://${file.absolutePath}"
      val tmp = File(dir, file.name + ".part")
      try {
        val conn = (java.net.URL(url).openConnection() as java.net.HttpURLConnection).apply {
          setRequestProperty("User-Agent", "MitaiGo/1.0 (language-learning app)")
          connectTimeout = 20_000
          readTimeout = 30_000
          instanceFollowRedirects = true
        }
        val total = conn.contentLengthLong
        conn.inputStream.use { input ->
          FileOutputStream(tmp).use { out ->
            val buf = ByteArray(64 * 1024)
            var read = 0L
            var last = -1
            while (true) {
              val n = input.read(buf)
              if (n < 0) break
              out.write(buf, 0, n)
              read += n
              if (total > 0) {
                val pct = (read * 100 / total).toInt()
                if (pct != last) {
                  last = pct
                  sendEvent("onProgress", mapOf("progress" to pct / 100.0, "stage" to "download"))
                }
              }
            }
          }
        }
        conn.disconnect()
        if (!tmp.renameTo(file)) throw CodedException("SAVE_FAILED", "No se pudo guardar el video", null)
      } catch (e: CodedException) {
        tmp.delete()
        throw e
      } catch (e: Exception) {
        tmp.delete()
        throw CodedException("DOWNLOAD_FAILED", "No se pudo descargar el video: ${e.message}", e)
      }
      "file://${file.absolutePath}"
    }

    /** Borra los videos descargados para transcribir. */
    AsyncFunction("clearMedia") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      File(context.cacheDir, "media").deleteRecursively()
      true
    }

    /** Borra los WAV temporales de transcripciones anteriores. */
    AsyncFunction("clearCache") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      context.cacheDir.listFiles()?.filter { it.isDirectory && it.name.startsWith("segments_") }?.forEach { it.deleteRecursively() }
      true
    }
  }
}

private class ShortBuilder {
  private var data = ShortArray(1 shl 16)
  var size = 0
    private set

  fun add(v: Short) {
    if (size == data.size) data = data.copyOf(data.size * 2)
    data[size++] = v
  }

  fun toArray(): ShortArray = data.copyOf(size)
}

/** Remuestreo lineal a 16 kHz, muestra a muestra. */
private class Resampler(private var inRate: Int) {
  private var t = 0.0
  private var prev = 0f
  private var hasPrev = false

  fun setRate(rate: Int) {
    inRate = rate
  }

  fun push(x: Float, out: ShortBuilder) {
    if (!hasPrev) {
      prev = x
      hasPrev = true
      return
    }
    val step = inRate.toDouble() / RATE
    while (t <= 1.0) {
      val v = prev + (x - prev) * t.toFloat()
      out.add((max(-1f, min(1f, v)) * 32767f).toInt().toShort())
      t += step
    }
    t -= 1.0
    prev = x
  }
}

private class Decoded(val pcm: ShortArray, val startUs: Long, val reachedEnd: Boolean)

private fun decodeToMono16k(url: String, startS: Double, lengthS: Double, progress: (Double) -> Unit): Decoded {
  val extractor = MediaExtractor()
  try {
    if (url.startsWith("file://")) extractor.setDataSource(url.removePrefix("file://"))
    else extractor.setDataSource(url, mapOf("User-Agent" to "MitaiGo/1.0"))
  } catch (e: Exception) {
    extractor.release()
    throw CodedException("OPEN_FAILED", "No se pudo abrir el video: ${e.message}", e)
  }

  var track = -1
  var format: MediaFormat? = null
  for (i in 0 until extractor.trackCount) {
    val f = extractor.getTrackFormat(i)
    if (f.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) {
      track = i
      format = f
      break
    }
  }
  if (track < 0 || format == null) {
    extractor.release()
    throw CodedException("NO_AUDIO", "El video no tiene pista de audio", null)
  }
  extractor.selectTrack(track)

  val mime = format.getString(MediaFormat.KEY_MIME)!!
  val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
  val requestedStartUs = (startS * 1_000_000).toLong()
  if (requestedStartUs > 0) extractor.seekTo(requestedStartUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
  val firstUs = max(0L, extractor.sampleTime)
  val limitUs = requestedStartUs + (lengthS * 1_000_000).toLong()
  val totalUs = limitUs - firstUs
  var reachedEnd = false

  val codec = MediaCodec.createDecoderByType(mime)
  codec.configure(format, null, null, 0)
  codec.start()

  var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
  var floatPcm = false
  val resampler = Resampler(format.getInteger(MediaFormat.KEY_SAMPLE_RATE))
  val out = ShortBuilder()
  val info = MediaCodec.BufferInfo()
  var inputDone = false
  var outputDone = false
  var lastReported = -1

  try {
    while (!outputDone) {
      if (!inputDone) {
        val inIdx = codec.dequeueInputBuffer(10_000)
        if (inIdx >= 0) {
          val buf = codec.getInputBuffer(inIdx)!!
          val n = extractor.readSampleData(buf, 0)
          if (n < 0 || extractor.sampleTime > limitUs) {
            if (n < 0) reachedEnd = true
            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(inIdx, 0, n, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }

      val outIdx = codec.dequeueOutputBuffer(info, 10_000)
      if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val f = codec.outputFormat
        channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        resampler.setRate(f.getInteger(MediaFormat.KEY_SAMPLE_RATE))
        floatPcm = f.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
          f.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
      } else if (outIdx >= 0) {
        val buf = codec.getOutputBuffer(outIdx)!!
        buf.position(info.offset)
        buf.limit(info.offset + info.size)
        val ordered = buf.slice().order(ByteOrder.nativeOrder())
        if (floatPcm) {
          val fb = ordered.asFloatBuffer()
          while (fb.remaining() >= channels) {
            var sum = 0f
            for (c in 0 until channels) sum += fb.get()
            resampler.push(sum / channels, out)
          }
        } else {
          val sb = ordered.asShortBuffer()
          while (sb.remaining() >= channels) {
            var sum = 0f
            for (c in 0 until channels) sum += sb.get() / 32768f
            resampler.push(sum / channels, out)
          }
        }
        codec.releaseOutputBuffer(outIdx, false)
        if (totalUs > 0) {
          val pct = (min(1.0, max(0L, info.presentationTimeUs - firstUs).toDouble() / totalUs) * 100).toInt()
          if (pct != lastReported && pct % 5 == 0) {
            lastReported = pct
            progress(pct / 100.0)
          }
        }
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
      }
    }
  } finally {
    codec.stop()
    codec.release()
    extractor.release()
  }
  if (durationUs in 1..limitUs) reachedEnd = true
  return Decoded(out.toArray(), firstUs, reachedEnd)
}

/** Frases según la energía: voz por encima del ruido de fondo, cortes en silencios. */
private fun findSegments(pcm: ShortArray): List<Pair<Int, Int>> {
  val frames = pcm.size / FRAME
  if (frames == 0) return emptyList()
  val db = DoubleArray(frames) { f ->
    var sum = 0.0
    for (i in f * FRAME until (f + 1) * FRAME) {
      val v = pcm[i] / 32768.0
      sum += v * v
    }
    20 * log10(sqrt(sum / FRAME) + 1e-9)
  }
  // Umbral relativo al rango dinámico: el audio comprimido (música de fondo, voz constante)
  // tiene poca diferencia entre ruido y voz, así que un margen fijo no detectaría nada.
  val sorted = db.sortedArray()
  val floor = sorted[(frames * 0.15).toInt().coerceIn(0, frames - 1)]
  val loud = sorted[(frames * 0.90).toInt().coerceIn(0, frames - 1)]
  val threshold = max(floor + max(4.0, (loud - floor) * 0.3), -60.0)

  val result = mutableListOf<Pair<Int, Int>>()
  var start = -1
  var silence = 0
  for (f in 0 until frames) {
    val voiced = db[f] > threshold
    if (start < 0) {
      if (voiced) {
        start = f
        silence = 0
      }
      continue
    }
    silence = if (voiced) 0 else silence + 1
    val length = f - start
    val endBySilence = silence >= MIN_SILENCE_FRAMES
    if (endBySilence || length >= MAX_SEGMENT_FRAMES) {
      val end = if (endBySilence) f - silence + 1 else f
      if (end - start >= MIN_SEGMENT_FRAMES) result.add(start to end)
      start = if (endBySilence) -1 else f
      silence = 0
    }
  }
  if (start >= 0 && frames - start >= MIN_SEGMENT_FRAMES) result.add(start to frames)

  // Si no se encontraron pausas claras, se corta en ventanas fijas (saltando las que son silencio).
  if (result.isEmpty()) {
    val window = 266 // ~8 s
    var f = 0
    while (f < frames) {
      val end = min(frames, f + window)
      var peak = -200.0
      for (i in f until end) peak = max(peak, db[i])
      if (end - f >= MIN_SEGMENT_FRAMES && peak > -55.0) result.add(f to end)
      f = end
    }
  }

  return result.map { (s, e) ->
    val from = max(0, s - PAD_FRAMES) * FRAME
    val to = min(frames, e + PAD_FRAMES) * FRAME
    from to to
  }
}

private fun writeWav(file: File, pcm: ShortArray, from: Int, to: Int) {
  val samples = to - from
  val dataBytes = samples * 2
  val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
    put("RIFF".toByteArray())
    putInt(36 + dataBytes)
    put("WAVE".toByteArray())
    put("fmt ".toByteArray())
    putInt(16)
    putShort(1) // PCM
    putShort(1) // mono
    putInt(RATE)
    putInt(RATE * 2)
    putShort(2)
    putShort(16)
    put("data".toByteArray())
    putInt(dataBytes)
  }
  FileOutputStream(file).use { os ->
    os.write(header.array())
    val body = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
    for (i in from until to) body.putShort(pcm[i])
    os.write(body.array())
  }
}
