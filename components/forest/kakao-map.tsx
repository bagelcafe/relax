"use client";

import { useEffect, useRef, useState } from "react";

/** The few parts of the Kakao Maps SDK used here. */
type KakaoMaps = {
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => unknown;
  Map: new (container: HTMLElement, options: { center: unknown; level: number }) => { relayout: () => void; setCenter: (c: unknown) => void };
  Marker: new (options: { position: unknown; map: unknown; title?: string }) => unknown;
  ZoomControl: new () => unknown;
};

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

let sdk: Promise<KakaoMaps> | null = null;

/** Loads the SDK once per page. autoload=false lets it load after the page is interactive. */
function loadKakaoMaps(appKey: string): Promise<KakaoMaps> {
  sdk ??= new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
    script.async = true;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps) return reject(new Error("Kakao Maps SDK did not initialize"));
      maps.load(() => resolve(maps));
    };
    script.onerror = () => reject(new Error("Kakao Maps SDK failed to load"));
    document.head.appendChild(script);
  }).catch((error) => {
    sdk = null; // allow a retry on the next open
    throw error;
  });
  return sdk;
}

/**
 * Kakao map with one marker. Calls `onUnavailable` when the SDK cannot load, for
 * example when the key is wrong or this domain is not registered for it, so the
 * caller can fall back to plain links.
 */
export function KakaoMap({
  appKey,
  lat,
  lng,
  title,
  onUnavailable,
}: {
  appKey: string;
  lat: number;
  lng: number;
  title: string;
  onUnavailable: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadKakaoMaps(appKey)
      .then((maps) => {
        if (cancelled || !container.current) return;
        const center = new maps.LatLng(lat, lng);
        const map = new maps.Map(container.current, { center, level: 6 });
        new maps.Marker({ position: center, map, title });
        setReady(true);
        // The sheet animates open; lay the map out again once it has its final size.
        setTimeout(() => {
          map.relayout();
          map.setCenter(center);
        }, 300);
      })
      .catch(() => {
        if (!cancelled) onUnavailable();
      });
    return () => {
      cancelled = true;
    };
  }, [appKey, lat, lng, title, onUnavailable]);

  return (
    <div
      ref={container}
      role="img"
      aria-label={`${title} 위치 지도`}
      className="aspect-[4/3] w-full overflow-hidden border bg-muted data-[ready=false]:animate-pulse"
      data-ready={ready}
    />
  );
}
