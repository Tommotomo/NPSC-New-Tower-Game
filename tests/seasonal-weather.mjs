import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WEATHER_TABLES, climateOf, isRainyWeather, isSnowyWeather, seasonOfMonth, weatherTableFor, worldTime, worldWeather,
} from '../dist/game/world-clock.js';
import {precipitation} from '../dist/ui/daylight.js';
import {RANDOM_MAIL_WEATHER_PHRASES} from '../dist/game/random-mail-data.js';
import {ICON_CATEGORIES, sceneIcons} from '../dist/ui/scene/icons.mjs';

const at = (place, date, hour) => ({place, clock:{startDate:date, elapsedMinutes:hour * 60}});
const pad = n => String(n).padStart(2, '0');

// 한 철(또는 한 달) 동안 4시간 묶음마다 날씨를 세어 본다.
function tally(place, year, months) {
  const out = {};
  for (const month of months) {
    for (let day = 1; day <= 28; day++) {
      for (let hour = 2; hour < 24; hour += 4) {
        const id = worldWeather(at(place, `${year}-${pad(month)}-${pad(day)}`, hour)).id;
        out[id] = (out[id] || 0) + 1;
      }
    }
  }
  return out;
}

// 계절 날씨를 넣기 전의 표(봄 · 가을은 이 표와 똑같아야 한다).
function legacyWeatherId(state) {
  const {year, month, dayOfMonth:day, hour} = worldTime(state);
  const place = state.place;
  const waterZone = place === 'floodgarden' || place === 'sailport';
  const bias = waterZone ? 19 : place === 'redforge' ? 7 : 0;
  const seed = ((year * 372 + month * 31 + day) * 7 + Math.floor(hour / 4) * 13 + bias) >>> 0;
  const roll = (Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0) % 100;
  return roll < 45 ? 'clear' : roll < 65 ? 'partly-cloudy' : roll < 77 ? 'overcast' : roll < 86 ? 'windy' : roll < 94 ? 'mist' : 'rain';
}

test('seasons follow the month and every weather table adds up to 100', () => {
  assert.deepEqual([1, 3, 6, 9, 12].map(seasonOfMonth), ['겨울', '봄', '여름', '가을', '겨울']);
  for (const [climate, seasons] of Object.entries(WEATHER_TABLES)) {
    for (const [season, rows] of Object.entries(seasons)) {
      assert.equal(rows.reduce((sum, [, weight]) => sum + weight, 0), 100, `${climate} ${season}`);
    }
  }
});

test('climates come from the continent: tower and valtera are temperate, snowcrest is snowbound', () => {
  assert.equal(climateOf('bellgate'), 'temperate');
  assert.equal(climateOf('blancfort'), 'temperate');
  assert.equal(climateOf('snowcrest'), 'snowbound');
  assert.equal(climateOf('havvik'), 'polar');
  assert.equal(climateOf('vetria'), 'mediterranean');
  assert.equal(climateOf('nazir'), 'arid');
  assert.equal(climateOf('tamarang'), 'tropical');
  assert.equal(climateOf('kaliska'), 'misty');
  // 사라와 우기(6–9월)엔 소나기가 건기보다 잦다
  const share = (rows, id) => rows.find(([kind]) => kind === id)?.[1] || 0;
  assert.ok(share(weatherTableFor('tamarang', 7), 'shower') > share(weatherTableFor('tamarang', 1), 'shower'));
});

test('spring and autumn keep the old weather exactly; summer keeps every old drizzle', () => {
  for (const place of ['bellgate', 'sailport', 'redforge']) {
    for (const month of [4, 10]) {
      for (let day = 1; day <= 28; day += 3) {
        for (let hour = 0; hour < 24; hour += 4) {
          const state = at(place, `2026-${pad(month)}-${pad(day)}`, hour);
          const legacy = legacyWeatherId(state), now = worldWeather(state).id;
          assert.equal(now === 'clear-night' ? 'clear' : now, legacy, `${place} ${state.clock.startDate} ${hour}시`);
        }
      }
    }
    for (let day = 1; day <= 28; day++) {
      for (let hour = 0; hour < 24; hour += 4) {
        const state = at(place, `2026-07-${pad(day)}`, hour);
        if (legacyWeatherId(state) === 'rain') assert.equal(worldWeather(state).id, 'rain');
      }
    }
  }
});

test('summer brings showers, winter brings snow, and there is no snow in summer on the tower continent', () => {
  const summer = tally('bellgate', 2026, [6, 7, 8]);
  const winter = tally('bellgate', 2026, [12, 1, 2]);
  assert.ok(summer.shower > 0, JSON.stringify(summer));
  assert.equal(summer.snow || 0, 0);
  assert.equal(summer['heavy-snow'] || 0, 0);
  assert.ok(winter.snow > 0, JSON.stringify(winter));
  assert.ok((winter.snow || 0) > (winter.rain || 0));
  assert.equal(winter.shower || 0, 0);
});

test('snowcrest snows most of the time; the salt plains never do', () => {
  const crest = tally('snowcrest', 2026, [7]);
  const snowy = (crest.snow || 0) + (crest['heavy-snow'] || 0);
  assert.ok(snowy / Object.values(crest).reduce((a, b) => a + b, 0) > .45, JSON.stringify(crest));
  const plains = tally('nazir', 2026, [1, 2, 12]);
  assert.equal((plains.snow || 0) + (plains['heavy-snow'] || 0), 0);
});

test('new weather has a label, an icon, a mail phrase and a sky effect', () => {
  const seen = new Map();
  for (const [place, months] of [['bellgate', [7, 12, 1]], ['snowcrest', [1]], ['tamarang', [7]]]) {
    for (const month of months) {
      for (let day = 1; day <= 28; day++) {
        for (let hour = 2; hour < 24; hour += 4) {
          const w = worldWeather(at(place, `2026-${pad(month)}-${pad(day)}`, hour));
          seen.set(w.id, w);
        }
      }
    }
  }
  assert.deepEqual(['shower', 'snow', 'heavy-snow'].map(id => seen.get(id)?.label), ['소나기', '눈', '함박눈']);
  assert.equal(seen.get('shower').icon, 'cloud-rain');
  assert.equal(seen.get('snow').icon, 'cloud-snow');
  assert.ok(sceneIcons['cloud-snow'].includes('<path'));
  assert.ok(ICON_CATEGORIES.world.includes('cloud-snow'));
  for (const id of ['rain', 'shower', 'snow', 'heavy-snow']) {
    assert.ok(RANDOM_MAIL_WEATHER_PHRASES[id], id);
    assert.ok(precipitation(id).amount > 0, id);
  }
  assert.ok(isRainyWeather('shower') && isRainyWeather('rain') && !isRainyWeather('snow'));
  assert.ok(isSnowyWeather('heavy-snow') && isSnowyWeather('snow') && !isSnowyWeather('rain'));
});

test('indoor places stay calm whatever the season', () => {
  const w = worldWeather(at('hall', '2026-01-10', 12));
  assert.equal(w.indoor, true);
  assert.equal(w.id, 'indoor-calm');
});
