import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { config } from "./config";

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: config.userPoolId,
      userPoolClientId: config.userPoolClientId,
      loginWith: { email: true },
    },
  },
});

// The ID token, not the access token: only it carries phone_number,
// phone_number_verified and cognito:groups, which the backend reads.
export async function idToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() ?? null;
  } catch {
    return null;
  }
}

export async function groups(): Promise<string[]> {
  try {
    const session = await fetchAuthSession();
    const g = session.tokens?.idToken?.payload["cognito:groups"];
    return Array.isArray(g) ? g.map(String) : [];
  } catch {
    return [];
  }
}
