import api, { API_BASE_URL } from "./axios";
import { useAuthStore } from "../store/authStore";

export async function sendOtp(mobile, type = "signup") {
  const response = await api.post("/auth/send-otp", {
    mobile,
    type,
  }); 

  return response.data;
}

export async function verifyOtp(mobile, code, type = "signup") {
  const response = await api.post("/auth/verify-otp", {
    mobile,
    type,
    code,
  });

  return response.data;
}

// `email` may be an email address OR a mobile number.
export async function loginWithPassword(email, password) {
  const response = await api.post("/auth/login/password", {
    email,
    password,
  });

  return response.data;
}

// When a login matches several accounts (shared email / mobile), the response
// has { multipleAccounts: true, accounts, selectionToken }; this opens the chosen one.
export async function selectAccount(selectionToken, userId) {
  const response = await api.post("/auth/select-account", {
    selectionToken,
    userId,
  });

  return response.data;
}

export async function forgotPassword(email) {
  const response = await api.post("/user/forgot-password", {
    email,
  });

  return response.data;
}

export async function resetPassword(token, newPassword, confirmPassword) {
  const response = await api.post("/user/reset-password", {
    token,
    newPassword,
    confirmPassword,
  });

  return response.data;
}

export async function sendSignupOtp(mobile) {
  return sendOtp(mobile, "signup");
}

export async function signupUser(payload, tempToken) {
  const signupToken = tempToken || useAuthStore.getState().tempToken;

  if (!signupToken) {
    throw new Error("Signup verification expired. Please verify OTP again.");
  }

  const response = await api.post("/user/signup", payload, {
    headers: {
      Authorization: `Bearer ${signupToken}`,
    },
  });

  return response.data;
}

// Navbar "Switch account": the accounts this session may switch between (offered at login).
export async function getSwitchAccounts(switchToken) {
  const response = await api.post("/auth/switch-accounts", { switchToken });
  return response.data;
}

// Open another of those accounts. The old session is ended on the server (like logout).
export async function switchAccount(switchToken, userId) {
  const response = await api.post("/auth/switch-account", {
    switchToken,
    userId,
    refreshToken: useAuthStore.getState().refreshToken || undefined,
  });
  return response.data;
}

export async function logoutUser() {
  const accessToken = useAuthStore.getState().accessToken;
  const response = await api.post(
    "/auth/logout",
    { refreshToken: useAuthStore.getState().refreshToken || undefined },
    accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
  );
  return response.data;
}

export function getApiErrorMessage(error, fallbackMessage = "Something went wrong") {
  if (error?.message === "Network Error") {
    return import.meta.env.DEV
      ? `Network error. Check backend & URL: ${API_BASE_URL}`
      : "Network error. Please check your connection and try again.";
  }

  return error?.response?.data?.message || error?.message || fallbackMessage;
}
