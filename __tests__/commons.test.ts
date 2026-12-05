import { toCommonsVideo } from '../src/read/commons';

const base = {
  title: 'File:Simpleshow (JP) Bhutan.OGV',
  videoinfo: [
    {
      url: 'https://upload.wikimedia.org/x.OGV',
      mime: 'application/ogg',
      duration: 209.4,
      thumburl: 'https://thumb/x.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:x',
      derivatives: [
        { src: 'https://u/240.webm', transcodekey: '240p.vp9.webm' },
        { src: 'https://u/480.webm', transcodekey: '480p.vp9.webm' },
      ],
      extmetadata: {
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
        Artist: { value: '<a href="x">Simpleshow Japan</a>' },
        ObjectName: { value: 'Bhutan GNH' },
        Categories: { value: 'Simpleshow videos in Japanese' },
      },
    },
  ],
};

describe('videos de Wikimedia Commons', () => {
  it('normaliza un video con licencia libre', () => {
    expect(toCommonsVideo(base)).toEqual({
      name: 'Simpleshow (JP) Bhutan.OGV',
      title: 'Bhutan GNH',
      durationS: 209,
      thumbUrl: 'https://thumb/x.jpg',
      playUrl: 'https://u/480.webm',
      audioUrl: 'https://u/240.webm',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      author: 'Simpleshow Japan',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:x',
    });
  });

  it('descarta licencias no libres o en revisión', () => {
    const withLicense = (lic: string, cats = '') => ({
      ...base,
      videoinfo: [
        {
          ...base.videoinfo[0],
          extmetadata: {
            ...base.videoinfo[0].extmetadata,
            LicenseShortName: { value: lic },
            Categories: { value: cats },
          },
        },
      ],
    });
    expect(toCommonsVideo(withLicense('CC BY-NC 4.0'))).toBeNull();
    expect(toCommonsVideo(withLicense('Fair use'))).toBeNull();
    expect(toCommonsVideo(withLicense('CC BY 3.0', 'License review needed (video)'))).toBeNull();
    expect(toCommonsVideo(withLicense('CC0'))).not.toBeNull();
  });

  it('descarta lo que no es video', () => {
    expect(toCommonsVideo({ ...base, videoinfo: [{ ...base.videoinfo[0], mime: 'image/png' }] })).toBeNull();
  });
});
