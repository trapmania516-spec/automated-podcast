import { onRequestKenyaHub } from "../_kenya-hub.js";

export async function onRequest(context) {
  return onRequestKenyaHub(context, "delivery-driver-jobs-kenya");
}
