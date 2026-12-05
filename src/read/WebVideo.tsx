import { forwardRef, useImperativeHandle, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

// Los tipos de clase de react-native-webview no encajan con @types/react 19: se tipa como componente.
const WV = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/**
 * Reproductor HTML5 para videos de Wikimedia Commons (WebM). Se controla desde fuera
 * (play, pausa, ir a un segundo, reproducir un tramo) y avisa del tiempo actual.
 */

export interface WebVideoHandle {
  play: () => void;
  pause: () => void;
  seek: (t: number) => void;
  /** Reproduce [start, end] y se resuelve al llegar al final. */
  playSegment: (start: number, end: number) => Promise<void>;
  setRate: (rate: number) => void;
}

interface Props {
  src: string;
  poster?: string | null;
  width: number;
  height: number;
  onTime?: (t: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onError?: () => void;
}

const html = (src: string, poster: string | null | undefined) => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;background:#000;height:100%;overflow:hidden}video{width:100%;height:100%;object-fit:contain}</style>
</head><body>
<video id="v" src=${JSON.stringify(src)} ${poster ? `poster=${JSON.stringify(poster)}` : ''} controls playsinline preload="metadata"></video>
<script>
var v = document.getElementById('v');
var stopAt = null;
function send(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
v.addEventListener('timeupdate', function () {
  if (stopAt !== null && v.currentTime >= stopAt) { stopAt = null; v.pause(); send({ type: 'segmentEnd' }); }
  send({ type: 'time', t: v.currentTime });
});
v.addEventListener('playing', function () { send({ type: 'playing', value: true }); });
v.addEventListener('pause', function () { send({ type: 'playing', value: false }); });
v.addEventListener('ended', function () { send({ type: 'playing', value: false }); });
v.addEventListener('error', function () { send({ type: 'error' }); });
window.mitaigo = function (c) {
  if (c.cmd === 'play') v.play();
  else if (c.cmd === 'pause') { stopAt = null; v.pause(); }
  else if (c.cmd === 'seek') { stopAt = null; v.currentTime = c.t; }
  else if (c.cmd === 'segment') { stopAt = c.end; v.currentTime = c.start; v.play(); }
  else if (c.cmd === 'rate') v.playbackRate = c.rate;
};
</script></body></html>`;

export const WebVideo = forwardRef<WebVideoHandle, Props>(function WebVideo(
  { src, poster, width, height, onTime, onPlayingChange, onError },
  ref,
) {
  const web = useRef<WebView>(null);
  const segmentDone = useRef<(() => void) | null>(null);
  const source = useMemo(() => ({ html: html(src, poster), baseUrl: 'https://commons.wikimedia.org' }), [src, poster]);

  const send = (c: object) =>
    web.current?.injectJavaScript(`window.mitaigo && window.mitaigo(${JSON.stringify(c)}); true;`);

  useImperativeHandle(ref, () => ({
    play: () => send({ cmd: 'play' }),
    pause: () => send({ cmd: 'pause' }),
    seek: (t) => send({ cmd: 'seek', t }),
    playSegment: (start, end) =>
      new Promise<void>((resolve) => {
        segmentDone.current?.();
        segmentDone.current = resolve;
        send({ cmd: 'segment', start, end });
      }),
    setRate: (rate) => send({ cmd: 'rate', rate }),
  }));

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; t?: number; value?: boolean };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'time' && typeof m.t === 'number') onTime?.(m.t);
    else if (m.type === 'playing') onPlayingChange?.(!!m.value);
    else if (m.type === 'segmentEnd') {
      segmentDone.current?.();
      segmentDone.current = null;
    } else if (m.type === 'error') onError?.();
  };

  return (
    <View style={{ width, height, backgroundColor: '#000', overflow: 'hidden' }}>
      <WV
        ref={web}
        source={source}
        style={{ width, height, backgroundColor: '#000' }}
        originWhitelist={['*']}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        onMessage={onMessage}
        scrollEnabled={false}
      />
    </View>
  );
});
