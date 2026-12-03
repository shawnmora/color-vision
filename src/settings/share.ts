import { dictionaries, type Language } from '../i18n/i18n.ts';
import { shareUrl, type ViewSettings } from './view.ts';

export function sharePayload(href: string, settings: ViewSettings, language: Language): ShareData {
  const d = dictionaries[language];
  const type = d[settings.type === 'protan' ? 'shareProtan' : settings.type === 'deutan' ? 'shareDeutan' : 'shareTritan'];
  return { url: shareUrl(href, settings), text: d.shareText.replace('{type}', type) };
}

export interface ShareServices {
  share?: (data: ShareData) => Promise<void>;
  copy: (url: string) => Promise<void>;
}
export async function shareView(data: ShareData, services: ShareServices): Promise<'shared' | 'copied' | 'cancelled' | 'manual'> {
  if (services.share) {
    try { await services.share(data); return 'shared'; }
    catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return 'cancelled';
    }
  }
  try { await services.copy(data.url!); return 'copied'; }
  catch { return 'manual'; }
}
