"use client";

import React from "react";
import {
  Atom,
  BookOpen,
  CalendarDays,
  Code2,
  Compass,
  FlaskConical,
  Landmark,
  Languages,
  Scale,
  Sigma,
} from "lucide-react";
import { resolveSubjectIconKey } from "@/lib/smartCalendarIcons";

export const SubjectBadgeIcon = React.memo(function SubjectBadgeIcon({
  courseCode,
  name,
  kind,
  size = 14,
}: {
  courseCode?: string;
  name?: string;
  kind?: "exam" | "event";
  size?: number;
}) {
  const key = resolveSubjectIconKey(courseCode, name, kind);
  switch (key) {
    case "code":
      return <Code2 size={size} aria-hidden="true" />;
    case "math":
      return <Sigma size={size} aria-hidden="true" />;
    case "physics":
      return <Atom size={size} aria-hidden="true" />;
    case "chemistry":
      return <FlaskConical size={size} aria-hidden="true" />;
    case "language":
      return <Languages size={size} aria-hidden="true" />;
    case "economics":
      return <Landmark size={size} aria-hidden="true" />;
    case "law":
      return <Scale size={size} aria-hidden="true" />;
    case "design":
      return <Compass size={size} aria-hidden="true" />;
    case "event":
      return <CalendarDays size={size} aria-hidden="true" />;
    default:
      return <BookOpen size={size} aria-hidden="true" />;
  }
});
