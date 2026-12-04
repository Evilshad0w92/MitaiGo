import { forwardRef } from 'react';
import YoutubePlayer, { type YoutubeIframeRef } from 'react-native-youtube-iframe';

/**
 * Reproductor oficial de YouTube (IFrame) sin modificar: no se tapa, no se quitan anuncios.
 * El HTML se genera localmente y la URL base identifica a la app como Referer,
 * como exige YouTube para los reproductores embebidos (errores 152/153 si falta).
 */
export const PLAYER_BASE_URL = 'https://com.mitaigo.app';

export type PlayerHandle = YoutubeIframeRef;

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
