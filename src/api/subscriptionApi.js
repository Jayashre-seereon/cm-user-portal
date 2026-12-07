import api from "./axios";

// remove HTML tags (same as your institute file)
function stripHtml(value) {
  if (!value) return "";
  return String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function extractListItems(html) {
  if (!html) return [];
  const matches = String(html).match(/<li[^>]*>([\s\S]*?)<\/li>/g) || [];
  if (matches.length > 0) {
    return matches.map((li) => stripHtml(li)).filter(Boolean);
  }
  const plain = stripHtml(html);
  return plain ? [plain] : [];
}
// convert API response → UI friendly format
function mapPlanItem(item, index) {
  return {
    id: String(item?.id ?? `plan-${index}`),
    name: item?.name || "Unnamed Plan",

    // convert HTML string → array (for List)
    features: stripHtml(item?.features)
      .split(".") // split if sentences
      .map((f) => f.trim())
      .filter(Boolean),
description: stripHtml(item?.description),
    descriptionList: extractListItems(item?.description),
    descriptionHtml: item?.description || "",
    validity: item?.validity || "",
    price: item?.price || "0",

    // flags for ribbon
    highestseller: item?.plan_type === "best seller",
    recommended: item?.plan_type === "recommended",

    modules: Array.isArray(item?.modules)
      ? item.modules.map((m) => m.title)
      : [],
  };
}

// main API function
export async function getPlans() {
  const response = await api.get("/plans");
  const items = Array.isArray(response?.data?.data)
    ? response.data.data
    : [];

  return items.map((item, index) => mapPlanItem(item, index));
}

export async function createOrder(planId) {
  const response = await api.post("/user/payment/create-order", { planId });
  return response?.data;
}

export async function verifyPayment(paymentData) {
  const response = await api.post("/user/payment/verify-payment", paymentData);
  return response?.data;
}

export async function getPaymentStatus(orderId) {
  const response = await api.get(`/user/payment/status/${encodeURIComponent(orderId)}`);
  return response?.data;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// No answer, timeout or a server error is worth retrying; a 4xx is the server's final answer.
const isRetryable = (error) => {
  const status = Number(error?.response?.status || 0);
  return !status || status >= 500 || status === 408 || status === 429;
};

/**
 * Runs after Razorpay checkout succeeds (the money is already taken). Same logic in the mobile app:
 * 1. verify-payment (up to 3 tries on network/server errors; the backend never activates twice)
 * 2. if that still fails, ask the server a few times whether Razorpay's webhook already activated the plan
 * @returns {Promise<"active" | "pending">} "pending" = paid, the webhook will activate it shortly
 */
export async function confirmSubscriptionPayment({ razorpay_order_id, razorpay_payment_id, razorpay_signature, planId }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await verifyPayment({ planId, razorpay_order_id, razorpay_payment_id, razorpay_signature });
      return "active";
    } catch (error) {
      if (!isRetryable(error)) break;
      if (attempt < 2) await wait(2000 * (attempt + 1));
    }
  }

  for (let check = 0; check < 5; check += 1) {
    try {
      const status = await getPaymentStatus(razorpay_order_id);
      if (status?.status === "success") return "active";
    } catch {
      // keep checking
    }
    if (check < 4) await wait(3000);
  }
  return "pending";
}