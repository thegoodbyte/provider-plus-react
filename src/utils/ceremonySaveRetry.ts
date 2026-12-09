/** Only definite pre-write rejections may use a fresh key; ambiguous retries keep their identity. */
export function ceremonySaveWasRejected(error: any): boolean {
  const status = Number(error?.response?.status);
  const message = error?.response?.data?.message;
  return status === 400 || (status === 409 && typeof message === 'string' && /^Ceremony #\d+ already exists\b/.test(message));
}
