import { toast } from "sonner";

export const showSuccess = (message: string, description?: string) => {
  toast.success(message, {
    description,
    duration: 3200,
  });
};

export const showError = (message: string, description?: string) => {
  toast.error(message, {
    description,
    duration: 4000,
  });
};

export const showLoading = (message: string, description?: string) => {
  return toast.loading(message, {
    description,
  });
};

export const dismissToast = (toastId: string | number) => {
  toast.dismiss(toastId);
};