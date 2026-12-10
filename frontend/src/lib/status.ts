import type { RequestStatus } from "@/services/requestService";

export const STATUS_LABEL: Record<RequestStatus, string> = {
  connecting: "Connecting",
  matching: "Matching",
  escalating: "Escalating",
  accepted: "Donor assigned",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};
