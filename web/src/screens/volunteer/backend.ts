import {
  autoSignIn,
  confirmResetPassword,
  confirmSignUp,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";
import { api } from "../../api/client";
import { ApiError, type VolunteerProfile, type VolunteerProfileInput } from "../../api/types";

export type CodeDestination = { medium: "SMS" | "EMAIL" | null; destination: string | null };

export type Backend = {
  demo: boolean;
  currentUser(): Promise<string | null>;
  signUp(email: string, password: string, phone: string): Promise<"confirm" | "done">;
  confirmSignUp(email: string, code: string): Promise<"signed_in" | "sign_in">;
  resendCode(email: string): Promise<void>;
  signIn(email: string, password: string): Promise<"signed_in" | "confirm">;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<CodeDestination>;
  confirmResetPassword(email: string, code: string, password: string): Promise<void>;
  myProfile(): Promise<VolunteerProfile | null>;
  saveProfile(p: VolunteerProfileInput): Promise<VolunteerProfile>;
  deleteProfile(): Promise<void>;
};

export class StepError extends Error {
  constructor(name: string) {
    super(name);
    this.name = name;
  }
}

export const cognitoBackend: Backend = {
  demo: false,

  async currentUser() {
    try {
      const u = await getCurrentUser();
      return u.signInDetails?.loginId ?? u.username;
    } catch {
      return null;
    }
  },

  async signUp(email, password, phone) {
    const out = await signUp({
      username: email,
      password,
      options: { userAttributes: { email, phone_number: phone }, autoSignIn: true },
    });
    return out.nextStep.signUpStep === "CONFIRM_SIGN_UP" ? "confirm" : "done";
  },

  async confirmSignUp(email, code) {
    const out = await confirmSignUp({ username: email, confirmationCode: code });
    if (out.nextStep.signUpStep !== "COMPLETE_AUTO_SIGN_IN") return "sign_in";
    try {
      const signedIn = await autoSignIn();
      return signedIn.isSignedIn ? "signed_in" : "sign_in";
    } catch {
      return "sign_in";
    }
  },

  async resendCode(email) {
    await resendSignUpCode({ username: email });
  },

  async signIn(email, password) {
    try {
      const out = await signIn({ username: email, password });
      if (out.isSignedIn) return "signed_in";
      if (out.nextStep.signInStep === "CONFIRM_SIGN_UP") return "confirm";
      if (out.nextStep.signInStep === "RESET_PASSWORD") throw new StepError("PasswordResetRequiredException");
      throw new StepError(`UnsupportedStep:${out.nextStep.signInStep}`);
    } catch (e) {
      if (e instanceof Error && e.name === "UserAlreadyAuthenticatedException") return "signed_in";
      throw e;
    }
  },

  async signOut() {
    await signOut();
  },

  async resetPassword(email) {
    const out = await resetPassword({ username: email });
    const d = out.nextStep.codeDeliveryDetails;
    const medium = d?.deliveryMedium === "SMS" || d?.deliveryMedium === "EMAIL" ? d.deliveryMedium : null;
    return { medium, destination: d?.destination ?? null };
  },

  async confirmResetPassword(email, code, password) {
    await confirmResetPassword({ username: email, confirmationCode: code, newPassword: password });
  },

  async myProfile() {
    try {
      return await api.myProfile();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },

  saveProfile: (p) => api.saveProfile(p),
  deleteProfile: () => api.deleteProfile(),
};
