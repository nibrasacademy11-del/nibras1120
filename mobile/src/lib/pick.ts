// A picture from the camera or the gallery, or a PDF: what the server accepts, made light enough
// to send from a phone (the long side at most 2000 points, as JPEG).
import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { Picked } from './api';

export type PickFrom = 'camera' | 'gallery' | 'file';
const LONG = 2000;

async function light(uri: string, w = 0, h = 0): Promise<Picked> {
  const long = Math.max(w, h);
  const actions = long > LONG ? [{ resize: w >= h ? { width: LONG } : { height: LONG } }] : [];
  const r = await manipulateAsync(uri, actions, { compress: 0.82, format: SaveFormat.JPEG });
  return { uri: r.uri, name: `nibras-${Date.now()}.jpg`, mime: 'image/jpeg' };
}

// null: the person closed the picker. 'denied': the phone does not let the app use the camera.
export async function pick(from: PickFrom, { square = false, word = false }: { square?: boolean; word?: boolean } = {}): Promise<Picked | null | 'denied'> {
  if (from === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return 'denied';
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: square, aspect: square ? [1, 1] : undefined });
    if (r.canceled) return null;
    return light(r.assets[0].uri, r.assets[0].width, r.assets[0].height);
  }
  if (from === 'gallery') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: square, aspect: square ? [1, 1] : undefined });
    if (r.canceled) return null;
    return light(r.assets[0].uri, r.assets[0].width, r.assets[0].height);
  }
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', ...(word ? ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'] : [])], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.mimeType || '').startsWith('image/')) return light(a.uri);
  return { uri: a.uri, name: a.name || 'file.pdf', mime: a.mimeType || 'application/pdf', size: a.size };
}
