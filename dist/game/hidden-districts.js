// 숨은 장소의 구역. 약속의 땅처럼 도시록(Atlas)에 실리지 않는 장소는 설계 모형의 world_* 표에 넣지 않으므로
// 구역도 여기에 직접 쓴다. 모양은 district-data.js(설계 모형에서 만든 구역)와 같다.
// 예배당 지하 성소 입구(폐구역 철문 어귀)는 마을 어귀 노릇을 하므로 구역으로 두지 않는다.
export const HIDDEN_DISTRICTS = Object.freeze([
  {
    id:'promisehold.assembly', town:'promisehold', ordinal:1, name:'지하 예배당 성전', label:'SUNKEN SANCTUARY',
    description:'허물다 만 예배당 바닥이 내려앉아 지하 회랑과 하나로 트인 성소 본당. 반쯤 부서진 석조 제단이 강단이 되었고, 천장 균열과 깨진 색유리 틈으로 바깥 종루 소리가 아득히 스며든다.',
    dailyLife:'낮에는 층 붕괴와 침식, 봉쇄로 밀려난 이들이 기둥 그늘마다 모여 상처를 돌보고, 밤이면 촛불 아래 모여 모세의 설교를 듣는다. 모세는 강단에 오르기 전 돌계단에 앉아 한 사람씩 이름을 부른다.',
    people:'모세, 기둥 그늘에 모인 재해 피해자들, 촛불을 나누는 신도',
    sceneSeed:'부서진 제단 발치에 종루가 폐기한 구역 문패와 끊어진 출정 인식표들이 촛농에 잠긴 채 놓여 있다.',
    suggestion:'돌계단에 앉아 부서진 제단과 강단 쪽을 내려다본다.',
    residents:['성소 배식소의 국 끓이는 아이'],
  },
  {
    id:'promisehold.greenhouse', town:'promisehold', ordinal:2, name:'색유리 독초원', label:'STAINED-GLASS POISON GARDEN',
    description:'무너진 예배당의 색유리 채광창 아래 축축한 지하 뜰이 이어진다. 침식된 흙을 옮겨 심은 이랑마다 푸른 포자와 맹독초가 자라고, 달이는 약솥에서 서늘하고 쓴 향이 번진다.',
    dailyLife:'미리암이 침식과 벌레가 먹은 잎까지 수확으로 세어 병자들의 해독제와 성소를 지킬 독연(毒煙) 재료를 가른다. 요양소에서 밀려난 침식 환자들이 이곳에서 달인 약을 받아 마신다.',
    people:'미리암, 약솥을 지키는 신도, 독초 바구니를 나르는 회복자',
    sceneSeed:'이랑 끝 금 간 찻잔 화분 하나에만 이름표가 없다. 미리암은 그 화분 앞에서 늘 한 번 멈춘다.',
    suggestion:'이름표가 없는 금 간 찻잔 화분을 들여다본다.',
    residents:[],
  },
  {
    id:'promisehold.newroad', town:'promisehold', ordinal:3, name:'봉쇄 파쇄갱', label:'BREACH TUNNEL WORKS',
    description:'예배당 지하 묘실 벽을 폭파해 종문성 기단 폐구역과 노을쇠 하층 폐갱으로 뚫어 놓은 비밀 수송로. 벽면에는 종루의 봉쇄선 지도와 기단 구조도가 겹겹이 붙었고, 강철 버팀목과 폭약 상자가 줄지어 섰다.',
    dailyLife:'카인이 기단 격벽의 약한 단면과 그 위 판잣집 지붕 위치를 대조하고, 파쇄조원들이 버팀목과 기폭 장치를 손질한다. 바깥으로 나가는 행동조는 새벽 어둠을 타 움직인다.',
    people:'카인, 격벽 도면을 살피는 파쇄조원, 버팀목을 나르는 청년',
    sceneSeed:'도면 한 장의 지하 통로 선이 폐구역 가장자리 판잣집 부엌 바로 밑을 지난다. 그 집 지붕 그림에만 붉은 동그라미가 쳐 있다.',
    suggestion:'벽에 붙은 기단 봉쇄선 도면을 들여다본다.',
    residents:[],
  },
  {
    id:'promisehold.ledgerroom', town:'promisehold', ordinal:4, name:'제단 뒤 성구실과 명부방', label:'SACRISTY LEDGER ROOM',
    description:'예배당 제단 뒤편, 타다 남은 성상과 피난민 유품 상자가 쌓인 옛 성구실 안쪽에 등잔 하나가 켜진 명부방이 있다. 종루의 장부에서 지워진 이들의 서약 명부가 선반을 채우고, 안쪽 철궤에는 자물쇠가 걸려 있다.',
    dailyLife:'명부지기가 성소에 들어온 사람들의 이름과 잃어버린 구역을 서약 명부에 옮겨 적고, 성소 목수가 부서진 예배당 참나무로 성소 신표를 깎는다. 성상 받침 옆의 납작한 돌에 작은 놋종이 놓여 있다.',
    people:'명부지기, 신표를 깎는 목수, 잃어버린 가족 이름을 묻는 신도',
    sceneSeed:'서약 명부 한 쪽에 같은 사람의 이름이 두 번 적혀 있다. 한 번은 떨리는 글씨, 한 번은 흔들림 없이 고른 글씨다.',
    suggestion:'서약 명부의 이름들을 한 줄씩 읽어 본다.',
    residents:['명부지기','신표를 깎는 목수'],
  },
  {
    id:'promisehold.iceroom', town:'promisehold', ordinal:5, name:'기단 심층 봉인실', label:'SEALED FOUNDATION VAULT',
    description:'성소 가장 깊은 지하, 예배당 주춧돌보다 더 아래로 파 내려간 작은 석실. 한쪽 벽이 탑의 검은 기단 원석과 맞닿아 있고, 돌 틈으로 희미한 맥동과 낡은 출정 각인이 비친다.',
    dailyLife:'평소에는 굳게 잠겨 있다. 설교가 끝난 깊은 밤마다 모세가 홀로 들어가 오래 머물다 나온다는 것만 모두가 안다.',
    people:'아무도 없다. 밤에는 모세',
    sceneSeed:'기단 원석 아래 돌바닥에 등잔 그을음이 한 자리에만 짙다. 누군가 같은 자리에 수없이 앉았다.',
    suggestion:'기단 원석 벽에 등잔을 가까이 대 본다.',
    residents:[],
  },
].map(d => Object.freeze(d)));
