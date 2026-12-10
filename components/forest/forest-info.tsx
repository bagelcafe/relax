"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { RiCalendarCloseLine, RiExternalLinkLine, RiMapPin2Line, RiPhoneLine, RiRouteLine } from "@remixicon/react";

import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { kakaoMapLinks, type ForestInfo } from "@/lib/forests/info";

import { KakaoMap } from "./kakao-map";

type InfoResponse = { info: ForestInfo; kakaoMapKey: string | null };

/** Photo, address, phone, closed day and map of one forest. Shows nothing if the forest is unknown. */
export function ForestInfoSection({ forestId }: { forestId: string }) {
  const [data, setData] = useState<InfoResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [mapFailed, setMapFailed] = useState(false);
  const onMapUnavailable = useCallback(() => setMapFailed(true), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/forests/${encodeURIComponent(forestId)}/info`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: InfoResponse) => {
        setData(body);
        setState("ready");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setState("missing");
      });
    return () => controller.abort();
  }, [forestId]);

  if (state === "missing") return null;
  if (!data) {
    return (
      <div className="flex flex-col gap-3 border-b p-6" aria-busy>
        <Skeleton className="aspect-[16/9] w-full" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>
    );
  }

  const { info, kakaoMapKey } = data;
  const links = kakaoMapLinks(info);
  const showMap = Boolean(kakaoMapKey && info.lat !== null && info.lng !== null && !mapFailed);

  return (
    <section className="flex flex-col gap-4 border-b p-6" aria-labelledby="forest-info-title">
      <h3 id="forest-info-title" className="font-heading text-sm font-semibold">
        휴양림 정보
      </h3>

      {info.photo && (
        <div className="relative aspect-[16/9] w-full overflow-hidden border bg-muted">
          <Image src={info.photo} alt={`${info.name} 전경`} fill sizes="(min-width: 640px) 32rem, 100vw" className="object-cover" />
        </div>
      )}

      <dl className="flex flex-col gap-2">
        {info.address && (
          <InfoRow icon={<RiMapPin2Line />} label="주소">
            {info.address}
          </InfoRow>
        )}
        {info.phone && (
          <InfoRow icon={<RiPhoneLine />} label="전화">
            <a className="underline-offset-4 hover:underline" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`}>
              {info.phone}
            </a>
          </InfoRow>
        )}
        {info.closedDay && (
          <InfoRow icon={<RiCalendarCloseLine />} label="휴무일">
            {info.closedDay}
          </InfoRow>
        )}
      </dl>

      {showMap && kakaoMapKey && info.lat !== null && info.lng !== null && (
        <KakaoMap appKey={kakaoMapKey} lat={info.lat} lng={info.lng} title={info.name} onUnavailable={onMapUnavailable} />
      )}

      <div className="flex flex-wrap gap-2">
        {links && (
          <>
            <ExternalButton href={links.map} icon={<RiMapPin2Line data-icon="inline-start" />}>
              카카오맵에서 보기
            </ExternalButton>
            <ExternalButton href={links.directions} icon={<RiRouteLine data-icon="inline-start" />}>
              길찾기
            </ExternalButton>
          </>
        )}
        {info.homepage && (
          <ExternalButton href={info.homepage} icon={<RiExternalLinkLine data-icon="inline-start" />}>
            홈페이지
          </ExternalButton>
        )}
      </div>
      <p className="text-muted-foreground">정보 출처: 숲나들e 시설검색</p>
    </section>
  );
}

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <dt className="sr-only">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ExternalButton({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <a className={buttonVariants({ variant: "outline", size: "sm" })} href={href} target="_blank" rel="noopener noreferrer">
      {icon}
      {children}
      <span className="sr-only"> (새 탭에서 열림)</span>
    </a>
  );
}
