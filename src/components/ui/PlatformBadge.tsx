"use client";

import React from "react";
import {
  Mail,
  Camera,
  Video,
  Hash,
  FileText,
  Calendar,
} from "lucide-react";
import type { PlatformId } from "@/lib/types";

export const PLATFORM_META: Record<
  PlatformId,
  {
    label: string;
    colorClass: string;
    iconBgClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  gmail: {
    label: "Gmail",
    colorClass: "text-rose-300 bg-rose-500/10 border-rose-500/25",
    iconBgClass: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    Icon: Mail,
  },
  instagram: {
    label: "Instagram",
    colorClass: "text-pink-300 bg-pink-500/10 border-pink-500/25",
    iconBgClass: "bg-pink-500/15 text-pink-400 border-pink-500/30",
    Icon: Camera,
  },
  youtube: {
    label: "YouTube",
    colorClass: "text-red-300 bg-red-500/10 border-red-500/25",
    iconBgClass: "bg-red-500/15 text-red-400 border-red-500/30",
    Icon: Video,
  },
  slack: {
    label: "Slack",
    colorClass: "text-purple-300 bg-purple-500/10 border-purple-500/25",
    iconBgClass: "bg-purple-500/15 text-purple-400 border-purple-500/30",
    Icon: Hash,
  },
  notion: {
    label: "Notion",
    colorClass: "text-zinc-200 bg-zinc-500/15 border-zinc-400/25",
    iconBgClass: "bg-zinc-500/20 text-zinc-200 border-zinc-400/30",
    Icon: FileText,
  },
  calendar: {
    label: "Google Calendar",
    colorClass: "text-sky-300 bg-sky-500/10 border-sky-500/25",
    iconBgClass: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    Icon: Calendar,
  },
};

export const ALL_PLATFORMS: PlatformId[] = [
  "gmail",
  "instagram",
  "youtube",
  "slack",
  "notion",
  "calendar",
];

interface PlatformBadgeProps {
  platform: PlatformId;
  size?: "sm" | "md";
}

export function PlatformBadge({ platform, size = "sm" }: PlatformBadgeProps) {
  const meta = PLATFORM_META[platform] ?? {
    label: platform,
    colorClass: "text-zinc-300 bg-zinc-800 border-zinc-700",
    Icon: FileText,
  };
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${meta.colorClass} ${
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <Icon className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
      <span>{meta.label}</span>
    </span>
  );
}
