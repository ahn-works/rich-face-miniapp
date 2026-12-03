/* =========================================================================
   이미지 전처리: EXIF 회전 보정 + 최대 1024px 리사이즈
   - 기존 레포가 이 단계를 통째로 빠뜨려서 휴대폰 세로 사진이 눕거나
     포커싱이 어긋났습니다.
   - 결과 canvas 는 그대로 MediaPipe 에 넣고, dataUrl 은 화면 표시에 씁니다.
     둘은 "같은 픽셀 좌표계"라서 오버레이가 정확히 맞습니다.
   ========================================================================= */

export interface ProcessedImage {
  /** EXIF 보정 + 리사이즈된 캔버스 (MediaPipe 입력 / 표시 공통 좌표계) */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** <img src> 로 바로 쓸 수 있는 JPEG dataURL */
  dataUrl: string;
}

const MAX_SIDE = 1024;

/** 긴 변을 MAX_SIDE 로 맞추는 스케일 (확대는 하지 않음) */
function fitScale(w: number, h: number): number {
  const longest = Math.max(w, h);
  return longest > MAX_SIDE ? MAX_SIDE / longest : 1;
}

function drawToCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
): ProcessedImage {
  const scale = fitScale(srcW, srcH);
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context 생성 실패');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  return { canvas, width, height, dataUrl: canvas.toDataURL('image/jpeg', 0.9) };
}

/**
 * 1순위: createImageBitmap({ imageOrientation: 'from-image' })
 * → 브라우저가 EXIF 방향을 알아서 적용해준다(최신 WebView 지원).
 */
async function viaImageBitmap(file: Blob): Promise<ProcessedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return drawToCanvas(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/** JPEG EXIF Orientation(1~8) 최소 파서 — 폴백 경로용 */
function readExifOrientation(buf: ArrayBuffer): number {
  const view = new DataView(buf);
  if (view.byteLength < 2 || view.getUint16(0) !== 0xffd8) return 1; // JPEG 아님
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00) break; // 마커 아님
    const size = view.getUint16(offset + 2); // 세그먼트 길이(빅엔디언, length 2바이트 포함)
    if (marker === 0xffe1) {
      const app1 = offset + 4;
      if (view.getUint32(app1) !== 0x45786966) return 1; // "Exif"
      const tiff = app1 + 6;
      const little = view.getUint16(tiff) === 0x4949;
      const dirStart = tiff + view.getUint32(tiff + 4, little);
      const entries = view.getUint16(dirStart, little);
      for (let i = 0; i < entries; i++) {
        const entry = dirStart + 2 + i * 12;
        if (view.getUint16(entry, little) === 0x0112) {
          return view.getUint16(entry + 8, little) || 1;
        }
      }
      return 1;
    }
    offset += 2 + size;
  }
  return 1;
}

/** orientation 에 맞춰 캔버스 변환 적용 */
function applyOrientation(
  img: HTMLImageElement,
  orientation: number,
): ProcessedImage {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = fitScale(iw, ih);
  const w = Math.round(iw * scale);
  const h = Math.round(ih * scale);

  const swap = orientation >= 5 && orientation <= 8;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context 생성 실패');

  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, h, w); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
    default: break;
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    dataUrl: canvas.toDataURL('image/jpeg', 0.9),
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지 로드 실패'));
    img.src = url;
  });
}

async function viaManualExif(file: Blob): Promise<ProcessedImage> {
  const buf = await file.arrayBuffer();
  const orientation = readExifOrientation(buf);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return applyOrientation(img, orientation);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 외부에서 쓰는 단일 진입점 */
export async function preprocessImage(file: Blob): Promise<ProcessedImage> {
  try {
    if (typeof createImageBitmap === 'function') {
      return await viaImageBitmap(file);
    }
  } catch {
    /* 폴백으로 진행 */
  }
  return viaManualExif(file);
}
