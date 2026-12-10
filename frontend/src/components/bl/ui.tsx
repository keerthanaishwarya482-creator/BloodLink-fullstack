import { Link } from "@tanstack/react-router";
import type { ReactNode, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { useUserLocation } from "./location-context";

export function Drop({ className, size = 22 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cn("fill-primary", className)} aria-hidden>
      <path d="M12 2s7 7.6 7 12.5A7 7 0 0 1 5 14.5C5 9.6 12 2 12 2z" />
    </svg>
  );
}

export function LocationPill() {
  const { status, request } = useUserLocation();
  const label =
    status === "granted"
      ? "Location active"
      : status === "locating"
        ? "Detecting location..."
        : status === "denied"
          ? "Location blocked"
          : status === "unsupported"
            ? "No location"
            : "Turn on location";
  const dot = status === "granted" ? "bg-success" : status === "locating" ? "bg-warning animate-pulse" : "bg-sand";
  return (
    <button
      type="button"
      onClick={() => status !== "granted" && void request()}
      className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[12px] font-medium"
    >
      <span className={cn("h-2 w-2 rounded-full", dot)} />
      {label}
    </button>
  );
}

export function BrandHeader({ title, right }: { title?: ReactNode; right?: ReactNode }) {
  return (
    <header className="pt-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2">
          <Drop />
          <span className="font-display text-[19px] font-bold tracking-tight">BloodLink</span>
        </Link>
        {right ?? <LocationPill />}
      </div>
      {title && <h1 className="mt-6 font-display text-[30px] leading-[36px] font-medium">{title}</h1>}
    </header>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <header className="bl-page-title grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 my-5 px-5 py-5 sm:px-7">
      <img
        className="bl-page-title-image"
        src="https://images.pexels.com/photos/37553398/pexels-photo-37553398/free-photo-of-healthcare-professional-conducting-blood-donation.jpeg?auto=compress&dpr=1&h=750&w=1260"
        alt=""
        aria-hidden="true"
        loading="lazy"
      />
      <div className="relative min-w-0">
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[.22em] text-primary">BloodLink · Care connects us</p>
        <h1 className="font-display text-[28px] leading-[34px] font-bold sm:text-[32px]">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-[14px] text-muted-foreground">{sub}</p>}
      </div>
      <div className="relative">{right}</div>
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-[20px] border border-border bg-card", className)}>{children}</section>;
}

export function EmptyState({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-border px-6 py-7 text-center text-[15px] leading-[22px] text-muted-foreground">
      {icon && <div className="mb-3 flex justify-center">{icon}</div>}
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ink" | "ghost-ruby" };
export function Button({ variant = "primary", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary-hover",
        variant === "secondary" && "border border-border bg-card text-foreground hover:bg-muted",
        variant === "ink" && "bg-secondary text-secondary-foreground",
        variant === "ghost-ruby" && "border border-primary/40 bg-card text-primary hover:bg-primary-soft",
        className,
      )}
    />
  );
}

export function SectionTitle({ children, meta }: { children: ReactNode; meta?: ReactNode }) {
  return (
    <div className="mt-6 mb-3 flex items-baseline justify-between">
      <h2 className="font-display text-[19px] font-medium">{children}</h2>
      {meta && <span className="text-[12px] text-muted-foreground">{meta}</span>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn("inline-block h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary", className)}
    />
  );
}
