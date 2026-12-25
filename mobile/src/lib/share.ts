// Sending a program or an article to someone, copying a number, and keeping a file from the server
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform, Share } from 'react-native';
import { toast } from '@/kit';
import { API_URL, ApiError, authHeader } from './api';

export async function share(text: string) {
  if (Platform.OS === 'web') { await Clipboard.setStringAsync(text); toast('نُسخ الرابط'); return; }
  await Share.share({ message: text }).catch(() => {});
}
export async function copy(text: string, done: string) { await Clipboard.setStringAsync(text); toast(done); }

// A file only this person may open: it is fetched with their session, then the phone offers to
// open it, save it or send it
export async function openFile(path: string, name: string, mime?: string) {
  if (Platform.OS === 'web') {
    const r = await fetch(`${API_URL}${path}`, { headers: authHeader() });
    if (!r.ok) throw new ApiError('تعذّر تحميل الملف. حاول مرة أخرى. | The file did not download. Please try again.', r.status);
    await Linking.openURL(URL.createObjectURL(await r.blob()));
    return;
  }
  const safe = name.replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 80) || 'nibras';
  const to = new File(Paths.cache, safe);
  if (to.exists) to.delete();
  const f = await File.downloadFileAsync(`${API_URL}${path}`, to, { headers: authHeader() });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: safe });
}
