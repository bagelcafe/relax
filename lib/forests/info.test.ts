import { describe, expect, it } from "vitest";

import { kakaoJavascriptKey } from "@/lib/env";

import { forests } from "./catalog";
import { getForestInfo, kakaoMapLinks } from "./info";
import { parseFacilityPage, parsePageCount } from "./info-parser";

/** One marker as foresttrip's facility search page writes it (string concatenation inside a script). */
const PAGE = `
<span class="paging_count">(3/47)</span>
var positions = [
  {content : '<div class="map_info" id="site1" >' +
      '<input type="hidden" id="0113">' +
      '<div class="info_wrap">' +
      '<div class="info_close"><a href="#none" onclick="fn_tourInfoHide(' +  "'" + "0113" + "'" + ')"><img src="/images/common/map_close.png" alt="닫기"></a></div>' +
      '<div class="info_title">'+
      ''+
      '가리왕산 자연휴양림</div>' +
      '<div class="info_text">' +
          '<div class="thumb"><img style="width:77px;height:70px;" src="https://image.foresttrip.go.kr/ino/instt/abc.jpg" alt="가리왕산 자연휴양림"></div>' +
          '<ul class="pt">' +
              '<li class="icon_01"> 강원 정선군 정선읍 가리왕산로 791 </li>' +
              '<li class="icon_02"> 033-562-5833</li>' +

              '<li class="icon_03"> 휴무일 :   매주          화요일       </li>' +
          '</ul>' +
      '</div>' +
      '<div class="info_button">' +
          '<a href="http://www.foresttrip.go.kr/0113" target="_blank"><span>홈페이지</span></a>' +
      '</div>' +
  '</div>',
  title : '가리왕산 자연휴양림',
  latlng : new daum.maps.LatLng(37.42673703,128.56964347)},
];`;

describe("parseFacilityPage", () => {
  it("reads photo, address, phone, closed day, homepage and coordinates of each marker", () => {
    expect(parseFacilityPage(PAGE)).toEqual([
      {
        id: "0113",
        name: "가리왕산 자연휴양림",
        address: "강원 정선군 정선읍 가리왕산로 791",
        phone: "033-562-5833",
        closedDay: "매주 화요일",
        photo: "https://image.foresttrip.go.kr/ino/instt/abc.jpg",
        homepage: "http://www.foresttrip.go.kr/0113",
        lat: 37.42673703,
        lng: 128.56964347,
      },
    ]);
    expect(parsePageCount(PAGE)).toBe(47);
  });
});

describe("forest info", () => {
  it("has an address and coordinates for every forest in the catalog", () => {
    const missing = forests.filter((f) => !getForestInfo(f.id)?.address || getForestInfo(f.id)?.lat == null);
    expect(missing.map((f) => f.name)).toEqual([]);
  });

  it("links to the place and directions on Kakao Map without an API key", () => {
    expect(kakaoMapLinks({ name: "유명산 자연휴양림", lat: 37.58, lng: 127.49 })).toEqual({
      map: "https://map.kakao.com/link/map/%EC%9C%A0%EB%AA%85%EC%82%B0%20%EC%9E%90%EC%97%B0%ED%9C%B4%EC%96%91%EB%A6%BC,37.58,127.49",
      directions: "https://map.kakao.com/link/to/%EC%9C%A0%EB%AA%85%EC%82%B0%20%EC%9E%90%EC%97%B0%ED%9C%B4%EC%96%91%EB%A6%BC,37.58,127.49",
    });
    expect(kakaoMapLinks({ name: "x", lat: null, lng: null })).toBeNull();
  });
});

describe("kakaoJavascriptKey", () => {
  it("prefers the documented names, then any KAKAO_* name that is not a REST or admin key", () => {
    expect(kakaoJavascriptKey({ KAKAO_REST_API_KEY: "rest", KAKAO_JAVASCRIPT_KEY: "js" })).toBe("js");
    expect(kakaoJavascriptKey({ KAKAO_REST_API_KEY: "rest", KAKAO_ADMIN_KEY: "admin", KAKAO_API_KEY: "key" })).toBe("key");
    expect(kakaoJavascriptKey({ KAKAO_REST_API_KEY: "rest" })).toBeNull();
    expect(kakaoJavascriptKey({})).toBeNull();
  });
});
