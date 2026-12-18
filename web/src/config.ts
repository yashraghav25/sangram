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
  // The camera and email offers need resources an account policy can block
  // (a new Lambda, an SNS topic), so each deployment says whether it has them.
  features: {
    photos: import.meta.env.VITE_FEATURE_PHOTOS === "on",
    emailAlerts: import.meta.env.VITE_FEATURE_EMAIL_ALERTS === "on",
  },
  city: {
    name: { hi: "दिल्ली", en: "Delhi" },
    centre: { lat: 28.6139, lon: 77.209 },
    emergency: "112",
    helpline: { name: "DUSIB shelter control room", phone: "14461" },
  },
};
