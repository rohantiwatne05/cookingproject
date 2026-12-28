export function getBookingRequestStorageKey(details: object) {
  return `rasoigo:booking-request:${JSON.stringify(details)}`;
}

export function getOrCreateBookingRequestId(
  storage: Pick<Storage, "getItem" | "setItem">,
  key: string,
  createId: () => string,
) {
  const existing = storage.getItem(key);
  if (existing) return existing;
  const requestId = createId();
  storage.setItem(key, requestId);
  return requestId;
}
