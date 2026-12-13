"use client";
/* Runs the page scripts after React has put the server-rendered page on screen, and removes
   everything they set up when the page goes away. */
import { useEffect } from "react";
import { initHome } from "./dom/home";
import { initPackage } from "./dom/package";
import { createScope } from "./dom/scope";
import { initSite } from "./dom/site";

export function HomeBehaviour() {
  useEffect(() => {
    const s = createScope();
    initSite(s);
    initHome(s);
    return () => s.dispose();
  }, []);
  return null;
}

export function PackageBehaviour() {
  useEffect(() => {
    const s = createScope();
    initSite(s);
    initPackage(s);
    return () => s.dispose();
  }, []);
  return null;
}
