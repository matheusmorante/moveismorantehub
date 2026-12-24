import type { AcademyImageRegion, AcademyScreenshot } from '../types';

export function imageRegionStyle(image: AcademyScreenshot, region: AcademyImageRegion) {
  return {
    left: `${100 * region.x / image.width}%`,
    top: `${100 * region.y / image.height}%`,
    width: `${100 * region.width / image.width}%`,
    height: `${100 * region.height / image.height}%`,
  };
}
