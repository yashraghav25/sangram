function env(name: string): string {
  const value = import.meta.env[name] as string | undefined;
  if (!value) throw new Error(`${name} is not set; copy web/.env.example to web/.env.local`);
  return value;
}

export const config = {
  apiUrl: env("VITE_API_URL").replace(/\/$/, ""),
  region: env("VITE_REGION"),
  mapKey: (import.meta.env.VITE_MAP_API_KEY as string | undefined) ?? "",
  userPoolId: env("VITE_USER_POOL_ID"),
  userPoolClientId: env("VITE_USER_POOL_CLIENT_ID"),
  city: {
    name: { hi: "दिल्ली", en: "Delhi" },
    centre: { lat: 28.6139, lon: 77.209 },
    emergency: "112",
    helpline: { name: "DUSIB shelter control room", phone: "14461" },
  },
};
