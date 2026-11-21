export function deletionMessageId(value: string | null | undefined): string {
  const id = value?.trim();
  if (!id || id.length > 998 || /[\r\n\0]/.test(id)) {
    throw new Error("Cet email n’a pas d’identifiant synchronisé. Relevez la boîte avant de réessayer.");
  }
  return id;
}
export function uniqueMessageUid(uids: number[]): number | null {
  if (uids.length > 1) throw new Error("Plusieurs messages correspondent : aucune suppression effectuée.");
  const uid = uids[0];
  if (uid === undefined) return null;
  if (!Number.isSafeInteger(uid) || uid < 1) throw new Error("Identifiant de message invalide.");
  return uid;
}
