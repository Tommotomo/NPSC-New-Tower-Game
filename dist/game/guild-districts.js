// 등반자 길드 지부 구역 (GUILD-PLAN.md 2절). 네 도시(종문성·노을쇠·돛나루·물버들뜰)의 첫 구역이다.
// 모양은 district-data.js(설계 모형에서 만든 구역)와 같다. 다른 게임 모듈을 불러오지 않는다.
// 네갈래 출장소는 이미 있는 구역(fourways.guildpost)을 그대로 쓴다.
export const GUILD_DISTRICTS = Object.freeze([
  {
    id:'bellgate.guild', town:'bellgate', ordinal:1, name:'등반자 길드 지부', label:'길드 지부',
    description:'종루 광장 남쪽 모퉁이의 이층 석조 건물. 문 위에 문턱도시 길드 문장이 걸렸고, 창구 옆 게시판에는 바깥 마을에서 모아 온 의뢰가 빽빽하다.',
    dailyLife:'아침이면 탑에 처음 드는 사람들이 출발 등록 줄을 서고, 서기는 이름과 행선지를 받아 적는다. 오후에는 피난 행렬과 우편 일로 사람들이 드나든다.',
    people:'지부 서기, 출발 등록 줄을 선 초행자, 우편 꾸러미를 맡기러 온 배달꾼',
    sceneSeed:'등록 줄 맨 끝의 초행자가 행선지 칸을 비워 둔 채 펜을 쥐고 망설인다.',
    suggestion:'창구 옆 게시판을 훑어본다.',
    residents:['지부 서기'],
  },
  {
    id:'redforge.guild', town:'redforge', ordinal:1, name:'등반자 길드 지부', label:'길드 지부',
    description:'갱도 입구가 내려다보이는 비탈의 낮은 벽돌집. 벽에 권양기 줄 시험표와 갱도별 귀환 시각표가 붙었고, 창구 위에는 그을린 안전등이 줄지어 걸렸다.',
    dailyLife:'교대 때마다 예인조와 채석 인부가 안전등을 받아 가고 돌려준다. 돌아오지 않은 등은 서기가 붉은 끈으로 묶어 둔다.',
    people:'지부 서기, 안전등을 받아 가는 예인조, 권양기 줄을 살피는 인부',
    sceneSeed:'안전등 걸이 하나에 붉은 끈이 묶여 있다. 서기는 그 자리를 비워 둔 채 다음 등을 건다.',
    suggestion:'안전등 걸이와 귀환 시각표를 살펴본다.',
    residents:['지부 서기'],
  },
  {
    id:'sailport.guild', town:'sailport', ordinal:1, name:'등반자 길드 지부', label:'길드 지부',
    description:'승강항 잔교 끝, 밧줄 창고를 고쳐 쓴 길드 지부. 지부 가운데 가장 붐빈다. 창구 뒤로 승강로 층별 운항표가 걸렸고, 바닥은 늘 젖어 있다.',
    dailyLife:'배가 닿을 때마다 승객 명단과 귀환 장부를 맞춘다. 한쪽 구석에는 구난소 가마솥이 늘 약하게 끓는다.',
    people:'지부 서기, 명단을 들고 온 뱃사람, 구난소 당번',
    sceneSeed:'운항표 아래 분필 칸에 "다음 배 — 한 명 덜 탐"이라고 적혔다가 반쯤 지워져 있다.',
    suggestion:'운항표와 귀환 장부를 맞춰 본다.',
    residents:['지부 서기','구난소 당번'],
  },
  {
    id:'floodgarden.guild', town:'floodgarden', ordinal:1, name:'등반자 길드 지부', label:'길드 지부',
    description:'수문 다리 곁, 물 위에 말뚝을 박아 세운 목조 지부. 창 아래로 수로가 흐르고, 게시판 종이마다 물기를 막는 밀랍이 발려 있다.',
    dailyLife:'상층 수로로 오르는 사람들이 배와 줄을 빌려 가고, 서기는 수위표를 보며 귀환 예정을 고쳐 적는다.',
    people:'지부 서기, 수위표를 읽는 사공, 젖은 지도를 말리는 등반자',
    sceneSeed:'밀랍 바른 게시판 종이 한 장만 물에 젖어 글씨가 번졌다. 서기가 그것을 새로 옮겨 적고 있다.',
    suggestion:'수위표 곁 게시판을 읽어 본다.',
    residents:['지부 서기'],
  },
]);
