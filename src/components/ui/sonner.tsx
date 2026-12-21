import { useTheme } from "next-themes";
import { Toaster as RadixToaster } from "sonner";

type ToasterProps = React.ComponentProps<typeof RadixToaster>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "dark" } = useTheme();

  return (
    <RadixToaster
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-[#0c0c0c]/95 group-[.toaster]:backdrop-blur-xl group-[.toaster]:text-foreground group-[.toaster]:border group-[.toaster]:border-white/15 group-[.toaster]:shadow-2xl group-[.toaster]:shadow-black/80 group-[.toaster]:rounded-2xl group-[.toaster]:font-['Poppins'] group-[.toaster]:p-4 group-[.toaster]:text-xs group-[.toaster]:gap-3 group-[.toaster]:cinematic-glow",
          title: "group-[.toast]:font-semibold group-[.toast]:text-white group-[.toast]:tracking-tight group-[.toast]:text-xs",
          description: "group-[.toast]:text-muted-foreground group-[.toast]:text-[11px] group-[.toast]:leading-normal",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-black group-[.toast]:font-bold group-[.toast]:text-xs group-[.toast]:px-3.5 group-[.toast]:py-1.5 group-[.toast]:rounded-xl group-[.toast]:shadow-md group-[.toast]:shadow-primary/20 hover:group-[.toast]:bg-primary/90 transition-all active:scale-95",
          cancelButton:
            "group-[.toast]:bg-white/10 group-[.toast]:text-white/80 group-[.toast]:font-medium group-[.toast]:text-xs group-[.toast]:px-3 group-[.toast]:py-1.5 group-[.toast]:rounded-xl hover:group-[.toast]:bg-white/15 transition-all",
          success:
            "group-[.toaster]:border-primary/40 group-[.toaster]:text-white [&_[data-icon]]:text-primary",
          error:
            "group-[.toaster]:border-red-500/40 group-[.toaster]:text-white [&_[data-icon]]:text-red-400",
          warning:
            "group-[.toaster]:border-amber-400/40 group-[.toaster]:text-white [&_[data-icon]]:text-amber-400",
          info:
            "group-[.toaster]:border-blue-400/40 group-[.toaster]:text-white [&_[data-icon]]:text-blue-400",
          closeButton:
            "group-[.toast]:bg-white/5 group-[.toast]:border group-[.toast]:border-white/10 group-[.toast]:text-muted-foreground hover:group-[.toast]:text-white hover:group-[.toast]:bg-white/10 transition-colors",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };