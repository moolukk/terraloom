import type { ApiSettings } from '../types/world';

export const DEFAULT_API_SETTINGS: ApiSettings = {
  provider: 'relay',
  apiKey: '',
  baseUrl: 'https://openrouter.ai/api/v1',
  imageModel: 'google/gemini-nano-banana-3',
};

const ALIGNMENT_GUARD =
  'CRITICAL PIXEL REGISTRATION RULE: Output on the EXACT same full canvas dimensions and pixel coordinates as the input image. DO NOT crop, DO NOT recenter, DO NOT zoom, DO NOT shift or alter camera angle. Every kept pixel must align 1:1 with the input.';

function stripDataUrl(input: string): { mimeType: string; data: string } {
  const m = input.match(/^data:([^;]+);base64,(.+)$/);
  if (m) return { mimeType: m[1], data: m[2] };
  return { mimeType: 'image/png', data: input };
}

async function callNanoBanana3(
  cfg: ApiSettings,
  args: {
    prompt: string;
    inputImage?: string;
    aspectRatio?: string;
    transparent?: boolean;
  }
): Promise<string> {
  if (!cfg.apiKey.trim()) {
    throw new Error('请先在「API 设置」中填写 Gemini 或 OpenRouter / 中转站 API Key。');
  }

  const finalPrompt = args.transparent
    ? `${args.prompt}\nOutput must be a crisp 8-bit RGBA PNG with a pure transparent background (alpha channel = 0 outside the object).`
    : args.prompt;

  if (cfg.provider === 'google') {
    const model = cfg.imageModel.trim() || 'gemini-nano-banana-3';
    // Try official v1beta interactions endpoint first (supports response_format.background = 'transparent')
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;

    const parts: any[] = [];
    if (args.inputImage) {
      const { mimeType, data } = stripDataUrl(args.inputImage);
      parts.push({ inline_data: { mime_type: mimeType, data } });
    }
    parts.push({ text: finalPrompt });

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
          imageConfig: {
            aspectRatio: args.aspectRatio || '1:1',
          },
        },
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error?.message || `Gemini API 错误 (${res.status})`);
    }
    const candParts = json?.candidates?.[0]?.content?.parts || [];
    for (const p of candParts) {
      if (p?.inlineData?.data) {
        return `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`;
      }
      if (p?.inline_data?.data) {
        return `data:${p.inline_data.mime_type || 'image/png'};base64,${p.inline_data.data}`;
      }
    }
    throw new Error('Nano Banana 3 未返回图像数据，请检查模型 ID 或提示词。');
  }

  // OpenRouter / OpenAI-compatible Relay
  const base = (cfg.baseUrl.trim() || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const model = cfg.imageModel.trim() || 'google/gemini-nano-banana-3';
  const content: any = args.inputImage
    ? [
        { type: 'image_url', image_url: { url: args.inputImage } },
        { type: 'text', text: finalPrompt },
      ]
    : finalPrompt;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey.trim()}`,
  };
  if (base.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'TerraLoom';
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      modalities: ['image', 'text'],
      messages: [{ role: 'user', content }],
    }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || `API 请求失败 (${res.status})`);
  }

  const msg = json?.choices?.[0]?.message;
  if (Array.isArray(msg?.images) && msg.images.length > 0) {
    const imgObj = msg.images[0];
    const url = imgObj?.image_url?.url || imgObj?.url;
    if (url) return url;
    if (imgObj?.b64_json) return `data:image/png;base64,${imgObj.b64_json}`;
  }
  if (Array.isArray(msg?.content)) {
    for (const b of msg.content) {
      if (b?.type === 'image_url' && b?.image_url?.url) return b.image_url.url;
      if (b?.inline_data?.data) {
        return `data:${b.inline_data.mime_type || 'image/png'};base64,${b.inline_data.data}`;
      }
    }
  }
  if (typeof msg?.content === 'string') {
    const m = msg.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/);
    if (m) return m[0];
  }
  throw new Error('中转接口未返回图像内容，请确认该渠道支持 Nano Banana 3 图像输出。');
}

export async function trimTransparentPng(dataUrl: string): Promise<{
  trimmedUrl: string;
  width: number;
  height: number;
  alphaZeroPct: number;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);

      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;
      let zeroAlpha = 0;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const a = data[(y * width + x) * 4 + 3];
          if (a === 0) zeroAlpha++;
          if (a > 12) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (minX >= maxX || minY >= maxY) {
        resolve({
          trimmedUrl: dataUrl,
          width,
          height,
          alphaZeroPct: Math.round((zeroAlpha / (width * height)) * 100),
        });
        return;
      }

      const pad = 8;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
      const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d')!.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);

      resolve({
        trimmedUrl: out.toDataURL('image/png'),
        width: sw,
        height: sh,
        alphaZeroPct: Math.round((zeroAlpha / (width * height)) * 100),
      });
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function generateGameSpriteWithNB3(
  cfg: ApiSettings,
  subject: string,
  styleName: string
): Promise<{
  imageUrl: string;
  width: number;
  height: number;
  alphaZeroPct: number;
}> {
  const styleDesc: Record<string, string> = {
    autumn:
      'Cozy hand-painted indie game gouache/acrylic style inspired by Where Water Goes, warm golden sunlight from upper-left, soft painterly edges, no black comic outlines',
    pixel:
      'Crisp authentic 16-bit SNES/GBA isometric pixel art, clean pixel clusters, vibrant cozy retro palette, sunlight from upper-left, no blurry edges',
    ghibli:
      'Studio Ghibli spring anime watercolor and gouache background style by Kazuo Oga, sunlit cream and warm terracotta pastel colors, sunlight from upper-left',
  };

  const prompt = `Single 3/4 top-down isometric game sprite of: ${subject}. Art style: ${
    styleDesc[styleName] || styleDesc.autumn
  }. Isolated on a COMPLETELY TRANSPARENT RGBA background (alpha=0), centered with padding, NO ground tile slab, NO shadow plane, NO text.`;

  const rawUrl = await callNanoBanana3(cfg, {
    prompt,
    aspectRatio: '1:1',
    transparent: true,
  });

  const trimmed = await trimTransparentPng(rawUrl);
  return {
    imageUrl: trimmed.trimmedUrl,
    width: trimmed.width,
    height: trimmed.height,
    alphaZeroPct: trimmed.alphaZeroPct,
  };
}

export async function decomposeIsometricSceneWithNB3(
  cfg: ApiSettings,
  sourceDataUrl: string,
  onStatus: (msg: string) => void
): Promise<{
  terrainUrl: string;
  foliageUrl: string;
  architectureUrl: string;
  normalUrl: string;
  depthUrl: string;
}> {
  onStatus('1/5 正在抽取无遮挡地形底图 (Inpaint Terrain)...');
  const terrainUrl = await callNanoBanana3(cfg, {
    inputImage: sourceDataUrl,
    aspectRatio: '16:9',
    transparent: false,
    prompt: `Remove ALL trees, bushes, buildings, cottages, and props from this isometric scene and cleanly inpaint the occluded grass, hills, paths, and riverbanks underneath. ${ALIGNMENT_GUARD}`,
  });

  onStatus('2/5 正在拆解透明前景建筑层 (Architecture RGBA)...');
  const architectureUrl = await callNanoBanana3(cfg, {
    inputImage: sourceDataUrl,
    aspectRatio: '16:9',
    transparent: true,
    prompt: `Extract ONLY the buildings, cottages, bridges, towers, and man-made structures onto a completely transparent RGBA background. Remove all terrain, water, sky, and trees. ${ALIGNMENT_GUARD}`,
  });

  onStatus('3/5 正在拆解透明植被树木层 (Foliage RGBA)...');
  const foliageUrl = await callNanoBanana3(cfg, {
    inputImage: sourceDataUrl,
    aspectRatio: '16:9',
    transparent: true,
    prompt: `Extract ONLY the trees, foliage canopies, and shrubs onto a completely transparent RGBA background. Remove all terrain, sky, water, and buildings. ${ALIGNMENT_GUARD}`,
  });

  onStatus('4/5 正在生成法线贴图 (Tangent-Space Normal Map)...');
  const normalUrl = await callNanoBanana3(cfg, {
    inputImage: terrainUrl,
    aspectRatio: '16:9',
    transparent: false,
    prompt: `Generate an accurate OpenGL tangent-space RGB normal map (#8080FF neutral up) of this exact isometric terrain geometry for real-time WebGL relighting. ${ALIGNMENT_GUARD}`,
  });

  onStatus('5/5 正在生成深度高度图 (Grayscale Depth Map)...');
  const depthUrl = await callNanoBanana3(cfg, {
    inputImage: terrainUrl,
    aspectRatio: '16:9',
    transparent: false,
    prompt: `Generate a smooth grayscale depth/elevation map of this exact isometric terrain (pure black sky outside the island, bright white on elevated hilltops/front cliffs, mid-gray meadows, darker carved stream). ${ALIGNMENT_GUARD}`,
  });

  return { terrainUrl, foliageUrl, architectureUrl, normalUrl, depthUrl };
}
