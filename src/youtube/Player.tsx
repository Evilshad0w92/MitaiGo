import { forwardRef } from 'react';
import { Platform } from 'react-native';
import YoutubePlayer, { type YoutubeIframeRef } from 'react-native-youtube-iframe';

/**
 * Reproductor oficial de YouTube (IFrame) sin modificar: no se tapa, no se quitan anuncios.
 * El HTML se genera localmente y la URL base identifica a la app como Referer,
 * como exige YouTube para los reproductores embebidos (errores 152/153 si falta).
 */
export const PLAYER_BASE_URL = 'https://com.mitaigo.app';

export type PlayerHandle = YoutubeIframeRef;

/**
 * El HTML local de react-native-youtube-iframe escucha las órdenes (play, pausa…) en `window`,
 * pero en Android el WebView las entrega en `document`, así que se perdían. Además no maneja
 * la velocidad. Este puente las atiende sin tocar el reproductor.
 */
function bridgeScript(target: 'document' | 'window', events: readonly string[], captions: boolean): string {
  return `(function(){
  if (window.__mitaigoBridge) return; window.__mitaigoBridge = true;
  var handle = ${JSON.stringify(events)};
  // Subtítulos: en Oído se quitan (YouTube a veces los activa traducidos); en Lectura, solo japonés.
  var wantCaptions = ${captions ? 'true' : 'false'};
  var appliedJa = false;
  // YouTube puede volver a activar subtítulos (p. ej. traducidos) al cargar o cambiar de calidad:
  // en Oído se quitan cada poco tiempo; en Lectura se elige la pista japonesa una vez.
  setInterval(function () {
    try {
      if (typeof player === 'undefined' || !player || !player.getPlayerState) return;
      var st = player.getPlayerState();
      if (st !== 1 && st !== 3) return;
      if (wantCaptions) {
        if (!appliedJa) {
          player.loadModule('captions');
          player.setOption('captions', 'track', { languageCode: 'ja' });
          appliedJa = true;
        }
      } else {
        player.unloadModule('captions');
      }
    } catch (err) {}
  }, 1500);
  ${target}.addEventListener('message', function (e) {
    try {
      var d = JSON.parse(e.data);
      if (typeof player === 'undefined' || !player || handle.indexOf(d.eventName) < 0) return;
      switch (d.eventName) {
        case 'playVideo': player.playVideo(); break;
        case 'pauseVideo': player.pauseVideo(); break;
        case 'muteVideo': player.mute(); break;
        case 'unMuteVideo': player.unMute(); break;
        case 'setPlaybackRate': player.setPlaybackRate(d.meta.playbackRate); break;
      }
    } catch (err) {}
  });
})(); true;`;
}

const ANDROID_EVENTS = ['playVideo', 'pauseVideo', 'muteVideo', 'unMuteVideo', 'setPlaybackRate'];
function webViewProps(captions: boolean) {
  const script =
    Platform.OS === 'android'
      ? bridgeScript('document', ANDROID_EVENTS, captions)
      : bridgeScript('window', ['setPlaybackRate'], captions);
  return { injectedJavaScriptBeforeContentLoaded: script };
}
const WEBVIEW_PROPS = { cc: webViewProps(true), nocc: webViewProps(false) };

interface Props {
  videoId: string;
  width: number;
  height: number;
  play: boolean;
  captions: boolean;
  /** Segundo desde el que empieza (al recrear el reproductor). */
  start?: number;
  playbackRate: number;
  onChangeState?: (state: string) => void;
  onError?: (error: string) => void;
  onReady?: () => void;
}

export const Player = forwardRef<PlayerHandle, Props>(function Player(
  { videoId, width, height, play, captions, start, playbackRate, onChangeState, onError, onReady },
  ref,
) {
  return (
    <YoutubePlayer
      ref={ref}
      videoId={videoId}
      width={width}
      height={height}
      play={play}
      playbackRate={playbackRate}
      onChangeState={onChangeState}
      onError={onError}
      onReady={onReady}
      useLocalHTML
      webViewProps={captions ? WEBVIEW_PROPS.cc : WEBVIEW_PROPS.nocc}
      baseUrlOverride={PLAYER_BASE_URL}
      initialPlayerParams={{
        cc_lang_pref: 'ja',
        showClosedCaptions: captions,
        rel: false,
        iv_load_policy: 3,
        start: start ? Math.floor(start) : undefined,
      }}
    />
  );
});
