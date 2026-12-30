export const rand = (value: number) => `R ${value.toLocaleString('en-ZA')}`;
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: 'Africa/Johannesburg' });
export const millions = (value: number) => `R ${(value / 1e6).toFixed(2)} m`;
export const HEALTH = { good: 'On track', warn: 'Watch', crit: 'Critical' };
