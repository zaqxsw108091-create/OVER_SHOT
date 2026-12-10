// ═══════════════════════════════════════════════════════════════
//  heroes3d.js — 영웅 4명의 전신 3D 모델과 3인칭 동작 (거점 점령 4:4의 AI 아군)
//  · 캐릭터 설정화를 따라 코드로 빚음: 스파크(검정·노랑 재킷, 미사일 소총), 카게(남색 옻칠 갑옷·투구, 일본도),
//    타이탄(회색 강화 갑옷·주황·푸른 빛줄, 전투 망치), 메디카(흰 코트·남색 슈트·청록 빛, 저격총, 치료 드론)
//  · 뼈대: 골반·몸통·머리·다리(정운동학) + 두 팔은 무기 손잡이를 쥐도록 2관절 계산(IK)
//  · 동작: 숨쉬기, 걷기(발이 바닥에 닿게 골반 높이 보정), 영웅별 공격(연사 반동·저격 반동·망치 내려찍기·사선 베기),
//    스킬(방벽 손 내밀기·미사일 발사·치료·거합 돌진 베기), 쓰러짐
//  · 무기는 1인칭과 같은 모델을 그대로 씀 (guns3d.js의 소총·저격총, titan3d.js의 망치), 일본도만 여기서 빚음
//  좌표(모델): 발밑 가운데가 원점, x 오른쪽, y 위, -z 앞. 단위 미터. 맵에는 HERO_SCALE을 곱해 놓음
// ═══════════════════════════════════════════════════════════════
const Heroes3D = (() => {
  'use strict';
  const V = () => FP3D.V;
  const st = { ready:false, failed:false, tex:null, H:{} };
  const HERO_SCALE = 0.354;          // 사람 1.75m ≈ 맵 0.62칸 (적 로봇과 같은 키)

  // ── 그림판: 얼굴·가면·문장·국기·표식 ─────────────────────────
  const RG = {
    faceSpark:[0,0,0.25,0.25], faceTitan:[0.25,0,0.5,0.25], faceMedi:[0.5,0,0.75,0.25], maskKage:[0.75,0,1,0.25],
    mon:[0,0.25,0.25,0.5], flag:[0.25,0.25,0.5,0.375], tri:[0.5,0.25,0.625,0.375], cross:[0.625,0.25,0.75,0.375],
    crossW:[0.75,0.25,0.875,0.375], shield:[0.875,0.25,1,0.375], bulwark:[0.25,0.375,0.5,0.5],
  };
  function paintAtlas(){
    const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0,0,1024,1024);
    // 얼굴: (ox,oy) 256칸. 피부 그러데이션 + 눈·눈썹·코 그림자·입
    const face = (ox, oy, o) => {
      const g = x.createRadialGradient(ox+128, oy+120, 20, ox+128, oy+128, 150);
      g.addColorStop(0, o.skin[0]); g.addColorStop(1, o.skin[1]); x.fillStyle = g; x.fillRect(ox, oy, 256, 256);
      // 볼 그늘
      x.fillStyle = 'rgba(120,60,40,0.16)'; x.beginPath(); x.ellipse(ox+52, oy+170, 26, 50, 0, 0, 7); x.ellipse(ox+204, oy+170, 26, 50, 0, 0, 7); x.fill();
      // 눈 (흰자 → 홍채 → 동공 → 반짝임) + 쌍꺼풀 선
      for (const s of [-1, 1]){
        const ex = ox+128+s*50, ey = oy+o.eyeY;
        x.fillStyle = '#f3eee8'; x.beginPath(); x.ellipse(ex, ey, 25, o.female ? 13 : 11, s*0.06, 0, 7); x.fill();
        x.fillStyle = o.iris; x.beginPath(); x.arc(ex-s*3, ey+1, o.female ? 11 : 10, 0, 7); x.fill();
        x.fillStyle = '#120a06'; x.beginPath(); x.arc(ex-s*3, ey+1, 5, 0, 7); x.fill();
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(ex-s*3+4, ey-3, 2.6, 0, 7); x.fill();
        x.strokeStyle = '#1a0f0a'; x.lineWidth = o.female ? 5 : 4; x.lineCap = 'round';
        x.beginPath(); x.ellipse(ex, ey+2, 27, o.female ? 15 : 13, s*0.06, Math.PI*1.08, Math.PI*1.92); x.stroke();
        if (o.female){ x.lineWidth = 3; x.beginPath(); x.moveTo(ex+s*24, ey-4); x.lineTo(ex+s*34, ey-10); x.stroke(); }    // 속눈썹 끝
        // 눈썹
        x.strokeStyle = o.brow; x.lineWidth = o.female ? 6 : 10;
        x.beginPath(); x.moveTo(ex-s*24, ey-26+(o.female?2:0)); x.quadraticCurveTo(ex, ey-36, ex+s*28, ey-28); x.stroke();
      }
      // 코 (그림자 선 + 콧망울)
      x.strokeStyle = 'rgba(110,55,35,0.45)'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(ox+120, oy+o.eyeY+6); x.quadraticCurveTo(ox+112, oy+o.eyeY+46, ox+122, oy+o.eyeY+56); x.stroke();
      x.fillStyle = 'rgba(110,55,35,0.35)'; x.beginPath(); x.ellipse(ox+128, oy+o.eyeY+58, 16, 6, 0, 0, 7); x.fill();
      // 입: 살짝 웃는 입
      x.strokeStyle = o.lip; x.lineWidth = o.female ? 7 : 5;
      x.beginPath(); x.moveTo(ox+98, oy+o.eyeY+86); x.quadraticCurveTo(ox+128, oy+o.eyeY+100, ox+160, oy+o.eyeY+82); x.stroke();
      if (o.female){ x.fillStyle = 'rgba(200,80,90,0.55)'; x.beginPath(); x.ellipse(ox+128, oy+o.eyeY+94, 22, 6, 0, 0, 7); x.fill(); }
      if (o.jaw){ x.strokeStyle = 'rgba(90,45,30,0.25)'; x.lineWidth = 6; x.beginPath(); x.moveTo(ox+40, oy+190); x.quadraticCurveTo(ox+128, oy+262, ox+216, oy+190); x.stroke(); }
    };
    face(0, 0,   { skin:['#e9c09f','#c98f6c'], iris:'#7a5422', brow:'#141010', lip:'#8a3d33', eyeY:112 });
    face(256, 0, { skin:['#dcae8a','#b3785a'], iris:'#3a2414', brow:'#0e0b0a', lip:'#7a3a2e', eyeY:110, jaw:true });
    face(512, 0, { skin:['#f3d2bb','#d9a68b'], iris:'#4a2c1a', brow:'#16100e', lip:'#b0404c', eyeY:114, female:true });
    // 카게 가면(멘포): 검은 금속 + 초록으로 빛나는 눈 + 입 부분 홈
    { const ox = 768, oy = 0;
      const g = x.createLinearGradient(0, oy, 0, oy+256); g.addColorStop(0,'#2a2f3a'); g.addColorStop(1,'#0d0f14'); x.fillStyle = g; x.fillRect(ox, oy, 256, 256);
      x.strokeStyle = '#3c4454'; x.lineWidth = 6; x.beginPath(); x.moveTo(ox+128, oy+40); x.lineTo(ox+128, oy+150); x.stroke();
      for (const s of [-1,1]){ x.fillStyle = '#062016'; x.beginPath(); x.moveTo(ox+128+s*20, oy+96); x.lineTo(ox+128+s*84, oy+84); x.lineTo(ox+128+s*70, oy+112); x.lineTo(ox+128+s*24, oy+114); x.closePath(); x.fill();
        x.fillStyle = '#4dffb6'; x.shadowColor = '#3cff9e'; x.shadowBlur = 18; x.beginPath(); x.moveTo(ox+128+s*26, oy+100); x.lineTo(ox+128+s*76, oy+90); x.lineTo(ox+128+s*66, oy+106); x.lineTo(ox+128+s*30, oy+108); x.closePath(); x.fill(); x.shadowBlur = 0; }
      x.fillStyle = '#05070a'; for (let i=0;i<5;i++) x.fillRect(ox+84+i*18, oy+176, 8, 30);
      x.strokeStyle = '#c9a040'; x.lineWidth = 5; x.beginPath(); x.moveTo(ox+60, oy+156); x.quadraticCurveTo(ox+128, oy+138, ox+196, oy+156); x.stroke(); }
    // 금빛 문장 (오동잎 무늬를 닮은 꽃 문양) — 남색 바탕
    { const ox = 0, oy = 256, cx = ox+128, cy = oy+128;
      x.fillStyle = '#1d2b4a'; x.fillRect(ox, oy, 256, 256);
      x.fillStyle = '#d9b154'; x.strokeStyle = '#7a5a1c'; x.lineWidth = 4;
      x.beginPath(); x.arc(cx, cy, 100, 0, 7); x.lineWidth = 10; x.strokeStyle = '#d9b154'; x.stroke();
      for (let i=0;i<5;i++){ const a = -Math.PI/2+i*Math.PI*2/5; x.beginPath(); x.ellipse(cx+Math.cos(a)*44, cy+Math.sin(a)*44, 34, 22, a, 0, 7); x.fill(); }
      x.fillStyle = '#1d2b4a'; x.beginPath(); x.arc(cx, cy, 22, 0, 7); x.fill(); x.fillStyle = '#d9b154'; x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.fill(); }
    // 태극기 (256×128)
    { const ox = 256, oy = 256, cx = ox+128, cy = oy+64;
      x.fillStyle = '#ffffff'; x.fillRect(ox, oy, 256, 128);
      x.save(); x.translate(cx, cy);
      x.fillStyle = '#cd2e3a'; x.beginPath(); x.arc(0, 0, 32, Math.PI, 0); x.fill();
      x.fillStyle = '#0047a0'; x.beginPath(); x.arc(0, 0, 32, 0, Math.PI); x.fill();
      x.fillStyle = '#cd2e3a'; x.beginPath(); x.arc(-16, 0, 16, 0, 7); x.fill();
      x.fillStyle = '#0047a0'; x.beginPath(); x.arc(16, 0, 16, 0, 7); x.fill();
      x.fillStyle = '#000';
      for (const [a, pat] of [[-0.98,[1,1,1]],[0.98,[1,0,1]],[Math.PI-0.98,[0,1,0]],[Math.PI+0.98,[0,0,0]]]){
        x.save(); x.rotate(a); for (let i=0;i<3;i++){ const yy = -60-i*10; if (pat[i]) x.fillRect(-16, yy, 32, 6); else { x.fillRect(-16, yy, 14, 6); x.fillRect(2, yy, 14, 6); } } x.restore(); }
      x.restore(); }
    // 노랑 삼각형 표식 (스파크)
    { const ox = 512, oy = 256; x.fillStyle = '#16171b'; x.fillRect(ox, oy, 128, 128);
      x.strokeStyle = '#f2c214'; x.lineWidth = 12; x.lineJoin = 'round'; x.beginPath(); x.moveTo(ox+24, oy+34); x.lineTo(ox+104, oy+34); x.lineTo(ox+64, oy+104); x.closePath(); x.stroke(); }
    // 빨간 십자 (흰 바탕) / 흰 십자 (갈색 주머니)
    { const ox = 640, oy = 256; x.fillStyle = '#eef1f5'; x.fillRect(ox, oy, 128, 128); x.fillStyle = '#e0404a'; x.fillRect(ox+48, oy+22, 32, 84); x.fillRect(ox+22, oy+48, 84, 32); }
    { const ox = 768, oy = 256; x.fillStyle = '#3a3330'; x.fillRect(ox, oy, 128, 128); x.fillStyle = '#e8e8e8'; x.fillRect(ox+50, oy+26, 28, 76); x.fillRect(ox+26, oy+50, 76, 28); }
    // 방패 문양 (타이탄 손바닥)
    { const ox = 896, oy = 256; x.fillStyle = '#10151d'; x.fillRect(ox, oy, 128, 128);
      x.strokeStyle = '#6fc2ff'; x.lineWidth = 9; x.beginPath(); x.moveTo(ox+64, oy+18); x.lineTo(ox+106, oy+34); x.lineTo(ox+100, oy+80); x.lineTo(ox+64, oy+110); x.lineTo(ox+28, oy+80); x.lineTo(ox+22, oy+34); x.closePath(); x.stroke(); }
    // 글자 띠 'BULWARK' (팔뚝)
    { const ox = 256, oy = 384; x.fillStyle = '#2b2f36'; x.fillRect(ox, oy, 256, 128); x.fillStyle = '#e0782a'; x.font = '900 40px Orbitron, Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BULWARK', ox+128, oy+64); }
    return c;
  }

  // ── 형태 빚기 도우미 ──────────────────────────────────────────
  const Ym = [0,-1,0], Yp = [0,1,0], Zf = [0,0,1], ZF = [0,0,-1];
  // 팔다리 한 토막: 원점에서 -y로 len, 단면 타원 (r0x,r0z) → (r1x,r1z)
  const limb = (b, o, len, r0x, r0z, r1x, r1z, n = 8) => b.lathe(o, Ym, Zf, [[0, r0x, r0z],[len*0.5, (r0x+r1x)/2*1.04, (r0z+r1z)/2*1.04],[len, r1x, r1z]], n, {smooth:true});
  const ring = (b, o, axis, up, t0, t1, rx, rz, n = 10) => b.lathe(o, axis, up, [[t0, rx, rz],[t1, rx, rz]], n, {smooth:true, cap0:false, cap1:false});
  const spike = (b, o, dir, r, len, n = 5) => b.lathe(o, FP3D.V.norm(dir), Math.abs(dir[1]) > 0.9 ? Zf : Yp, [[0, r],[len, 0]], n);
  // 머리: 피부 타원체 + 얼굴 그림 (앞면)
  function head(b, skin, faceRect, w = 0.094, h = 0.118, d = 0.104){
    b.mat(skin, 0, 0.62);
    b.lathe([0,0.005,0], Yp, Zf, [[-0.115,0.0,0.0],[-0.105,0.045,0.05],[-0.08,0.072,0.08],[-0.03,w*0.96,d*0.95],[0.02,w,d],[0.07,w*0.92,d*0.9],[0.105,w*0.62,d*0.62],[0.125,0,0]], 12, {smooth:true});
    b.lathe([0,-0.13,0.01], Yp, Zf, [[0,0.05,0.05],[0.06,0.052,0.05]], 10, {smooth:true});                          // 목
    for (const s of [-1,1]) b.box([s*0.094,0.0,0.01], [0.016,0.04,0.026], 0.006);                                   // 귀
    b.mat('#ffffff', 0, 0.6); facePatch(b, faceRect, w, d);
  }
  // 얼굴 그림을 머리 앞면 곡면을 따라 붙임 (평평한 판이면 네모나게 튀어나와 보이므로)
  function facePatch(b, rect, w, d, y0 = -0.1, y1 = 0.078, xs = 0.8){
    const N = 6, M = 6, X = t => (t*2-1)*w*xs, Yv = t => y1+(y0-y1)*t;
    const Z = (x, y) => { const k = Math.max(0, 1-(x/w)*(x/w)), yy = y < -0.03 ? 1-Math.pow((-0.03-y)/0.11, 2)*0.35 : 1; return -d*Math.sqrt(k)*yy*1.015-0.002; };
    for (let i=0;i<N;i++) for (let j=0;j<M;j++){
      const u0 = i/N, u1 = (i+1)/N, v0 = j/M, v1 = (j+1)/M;
      const P = (u, v) => { const x = X(u), y = Yv(v); return [x, y, Z(x, y)]; };
      const T = (u, v) => [rect[0]+(rect[2]-rect[0])*(1-u), rect[1]+(rect[3]-rect[1])*v];   // 앞에서 볼 때 왼쪽 = +x
      b.poly([P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)], [ (X(u0)+X(u1))/2, (Yv(v0)+Yv(v1))/2, 0 ], [T(u0,v0),T(u1,v0),T(u1,v1),T(u0,v1)]);
    }
  }

  // ── 공용 부품 ─────────────────────────────────────────────
  // 주먹 (쥔 손): 원점 = 쥔 물건의 축 가운데, y = 물건 축, +x = 손목 쪽, +z = 손등 쪽
  function fist(glove, trim, open){
    const b = FP3D.Builder();
    b.mat(...glove);
    if (open){                                                       // 편 손 (방벽을 펼칠 때)
      b.box([0.03,0,0.0], [0.05,0.085,0.026], 0.008);
      for (let i=0;i<4;i++) b.box([-0.03,-0.03+i*0.02,0.0], [0.07,0.016,0.018], 0.006);
      b.box([0.02,0.05,-0.006], [0.05,0.018,0.02], 0.006);
    } else {
      b.box([0.035,0,0.012], [0.05,0.088,0.05], 0.012);                // 손바닥·손등
      b.box([-0.006,0,0.0], [0.04,0.086,0.06], 0.014);                 // 감아쥔 손가락
      b.box([0.018,0.05,-0.018], [0.04,0.022,0.026], 0.008);           // 엄지
    }
    if (trim){ b.mat(...trim); b.box([0.062,0,0.012], [0.012,0.09,0.056], 0.004); }
    return b.data();
  }
  // 일본도: 원점 = 코등이(쓰바), +y = 칼끝 쪽, -z = 날
  function katana(){
    const b = FP3D.Builder();
    b.mat('#d6dbe3', 1, 0.12);
    const N = 10, L = 0.74;
    for (let i=0;i<N;i++){                                           // 살짝 휜 날 (휨은 등 쪽 +z)
      const t0 = i/N, t1 = (i+1)/N, y0 = 0.03+t0*L, y1 = 0.03+t1*L, z0 = 0.05*t0*t0, z1 = 0.05*t1*t1, w0 = 0.017*(1-t0*0.35), w1 = 0.017*(1-t1*0.35)*(i===N-1?0.2:1);
      b.poly([[0.004,y0,z0-w0],[0.004,y1,z1-w1],[0,y1,z1+w1*0.2],[0,y0,z0+w0*0.2]], [-1,y0,z0]);
      b.poly([[-0.004,y0,z0-w0],[-0.004,y1,z1-w1],[0,y1,z1+w1*0.2],[0,y0,z0+w0*0.2]], [1,y0,z0]);
      b.poly([[0.004,y0,z0-w0],[-0.004,y0,z0-w0],[-0.004,y1,z1-w1],[0.004,y1,z1-w1]], [0,y0,z0+1]);
    }
    b.mat('#5fd0ff', 0, 0.2, 2.2, 6);                                 // 날을 따라 흐르는 푸른 빛 (스킬 때 밝아짐)
    for (let i=0;i<N;i++){ const t0 = i/N, t1 = (i+1)/N; b.poly([[0.0045,0.03+t0*L,0.05*t0*t0-0.006],[0.0045,0.03+t1*L,0.05*t1*t1-0.006],[0.0045,0.03+t1*L,0.05*t1*t1-0.002],[0.0045,0.03+t0*L,0.05*t0*t0-0.002]], [-1,0.3,0]); }
    b.mat('#c9a040', 1, 0.3); b.box([0,0.018,0], [0.012,0.026,0.04], 0.003);             // 하바키
    b.lathe([0,0,0], Yp, Zf, [[-0.006,0.045,0.038],[0.008,0.045,0.038]], 12, {smooth:true});   // 쓰바
    b.mat('#121318', 0.3, 0.6); b.lathe([0,-0.006,0], Ym, Zf, [[0,0.016,0.014],[0.27,0.015,0.013]], 8, {smooth:true});   // 자루
    b.mat('#24407a', 0, 0.7); for (let y=0.02;y<0.26;y+=0.03) b.box([0,-0.006-y,0], [0.034,0.008,0.03], 0.004);   // 감은 끈
    b.mat('#c9a040', 1, 0.3); b.lathe([0,-0.276,0], Ym, Zf, [[0,0.017,0.015],[0.018,0.015,0.013]], 8, {smooth:true});   // 자루 끝 쇠
    return b.data();
  }
  // 칼집 (허리 왼쪽)
  function saya(){
    const b = FP3D.Builder(); b.mat('#121318', 0.5, 0.35);
    b.lathe([0,0,0], Ym, Zf, [[0,0.018,0.012],[0.7,0.015,0.01]], 8, {smooth:true}); b.mat('#c9a040',1,0.3); ring(b,[0,0,0],Ym,Zf,0,0.02,0.02,0.014); ring(b,[0,0,0],Ym,Zf,0.68,0.7,0.017,0.012);
    return b.data();
  }
  // 치료 드론 (메디카)
  function drone(){
    const b = FP3D.Builder();
    b.mat('#eef1f5', 0.3, 0.3); b.box([0,0,0], [0.15,0.09,0.13], 0.03);
    b.mat('#2a2f3a', 0.6, 0.4); b.box([0,-0.05,0], [0.1,0.03,0.09], 0.01);
    b.mat('#5ff0e6', 0, 0.2, 2.2, 7); b.box([0,0.047,0], [0.11,0.008,0.09], 0.003); b.box([0,0,-0.066], [0.1,0.02,0.004]);
    b.mat('#ffffff', 0, 0.4, 0.6); b.decal([0.0755,0,0], [0,0,-1], Yp, 0.07, 0.07, RG.cross); b.decal([-0.0755,0,0], Zf, Yp, 0.07, 0.07, RG.cross);
    for (const s of [-1,1]){ b.mat('#eef1f5',0.3,0.3); b.box([s*0.1,-0.03,0], [0.05,0.02,0.03], 0.006); b.mat('#2a2f3a',0.6,0.4); b.box([s*0.12,-0.065,-0.01], [0.012,0.05,0.012], 0.003); }
    return b.data();
  }

  // ── 영웅별 몸 ────────────────────────────────────────────────
  //  각 영웅: 뼈대 치수 SK + 부품 메시(pelvis, torso, head, thigh/shin/foot ×2, upper/fore ×2, handR, handL)
  //  SK: hipY 엉덩이 높이, hipX 엉덩이 좌우, th 허벅지, sh 정강이, waist 몸통 회전축 높이, neck 목 높이, shX/shY 어깨, ua 위팔, fa 아래팔
  const SK0 = { hipY:0.92, hipX:0.095, th:0.43, sh:0.43, ank:0.06, waist:1.0, neck:1.50, shX:0.19, shY:1.43, ua:0.30, fa:0.28 };

  function buildSpark(){
    const SK = { ...SK0 }, P = {};
    const BLK = ['#16171b',0.1,0.72], JK = ['#1b1c21',0.15,0.6], YEL = ['#f2c214',0.2,0.45], GRY = ['#8a9099',0.85,0.38], CY = '#3fd8ff', SKIN = '#e2b393';
    let b;
    // 골반: 검은 바지 + 벨트 + 버클 + 매달린 노랑 끈 + 주머니
    b = FP3D.Builder();
    b.mat(...BLK); b.lathe([0,-0.1,0], Yp, Zf, [[0,0.15,0.1],[0.14,0.16,0.105],[0.2,0.15,0.1]], 10, {smooth:true});
    b.mat('#0e0f12',0.4,0.5); ring(b,[0,0.06,0],Yp,Zf,0,0.045,0.165,0.11);
    b.mat(...GRY); b.box([0,0.083,-0.11], [0.06,0.04,0.014], 0.004); b.mat(CY,0,0.3,2.0,5); b.box([0.035,0.085,-0.115], [0.012,0.006,0.004]);
    b.mat(...YEL); b.box([-0.07,-0.05,-0.105], [0.03,0.2,0.006], 0.002); b.box([0.12,-0.12,-0.06], [0.028,0.26,0.006], 0.002);
    b.mat('#2a2b30',0.4,0.55); b.box([-0.17,-0.05,-0.02], [0.05,0.1,0.09], 0.012); b.box([0.17,-0.06,0.01], [0.045,0.12,0.08], 0.012);
    b.mat('#ffffff',0,0.6); b.decal([-0.17,-0.04,-0.066], [-1,0,0], Yp, 0.04, 0.04, RG.tri);
    P.pelvis = b.data();
    // 몸통: 검은 셔츠 + 열린 재킷(노랑 안감·높은 깃) + 노랑 멜빵 + 등의 연료통 두 개
    b = FP3D.Builder();
    b.mat('#121316',0.1,0.75); b.lathe([0,0,0], Yp, Zf, [[0,0.15,0.1],[0.2,0.165,0.11],[0.38,0.19,0.12],[0.48,0.17,0.11],[0.52,0.07,0.06]], 10, {smooth:true});
    b.mat(...JK);
    for (const s of [-1,1]){                                          // 재킷 앞판 (가운데가 열림)
      b.box([s*0.115,0.25,-0.09], [0.09,0.46,0.05], 0.015);
      b.box([s*0.16,0.27,0.0], [0.06,0.44,0.2], 0.02);
      b.mat(...YEL); b.box([s*0.07,0.27,-0.115], [0.012,0.42,0.012], 0.003); b.mat(...JK);   // 앞단 노랑 테
    }
    b.box([0,0.27,0.1], [0.32,0.44,0.05], 0.02);                     // 등판
    b.mat(...YEL); b.box([0,0.05,0.07], [0.34,0.03,0.14], 0.006);    // 밑단 노랑 띠
    b.mat(...YEL); for (const s of [-1,1]) b.at(FP3D.V.rotZ(s*0.25), [s*0.085,0.52,0.0], () => b.box([0,0,0], [0.02,0.09,0.11], 0.006));   // 높은 깃 (노랑 안쪽)
    b.mat(...JK); b.lathe([0,0.5,0.06], Yp, Zf, [[0,0.12,0.07],[0.09,0.1,0.06]], 8, {smooth:true});   // 모자 (등에 접힘)
    b.mat(...YEL); for (const s of [-1,1]) b.box([s*0.06,0.3,-0.104], [0.028,0.42,0.008], 0.002);   // 멜빵
    b.mat(...GRY); b.box([0.06,0.32,-0.11], [0.03,0.02,0.01], 0.003); b.box([-0.06,0.32,-0.11], [0.03,0.02,0.01], 0.003);
    for (const s of [-1,1]){                                          // 등의 연료통
      b.mat('#15161a',0.5,0.4); b.lathe([s*0.08,0.12,0.16], Yp, Zf, [[0,0.035],[0.36,0.035]], 10, {smooth:true});
      b.mat(...YEL); ring(b,[s*0.08,0.12,0.16],Yp,Zf,0.08,0.11,0.037,0.037); ring(b,[s*0.08,0.12,0.16],Yp,Zf,0.26,0.29,0.037,0.037);
      b.mat(...GRY); b.lathe([s*0.08,0.48,0.16], Yp, Zf, [[0,0.022],[0.04,0.018]], 8);
    }
    b.mat('#2a2b30',0.4,0.5); b.box([0,0.3,0.14], [0.08,0.3,0.03], 0.008);
    P.torso = b.data();
    // 머리: 얼굴 + 검은 머리(노랑 브릿지)
    b = FP3D.Builder(); head(b, SKIN, RG.faceSpark);
    b.mat('#111114',0,0.55); b.lathe([0,0.03,0.008], Yp, Zf, [[0,0.1,0.11],[0.05,0.098,0.108],[0.09,0.07,0.08],[0.11,0,0]], 10, {smooth:true});
    const hs = [[[0.0,0.1,-0.04],[0.1,0.4,-1]],[[-0.05,0.09,-0.05],[-0.5,0.1,-1]],[[0.05,0.09,-0.05],[0.5,0.2,-1]],[[0.0,0.12,0.02],[0,1,0.4]],[[0.06,0.1,0.04],[0.7,0.6,0.6]],[[-0.06,0.1,0.04],[-0.7,0.5,0.6]],[[0.0,0.08,0.08],[0,0.3,1]],[[0.08,0.05,-0.02],[1,0.1,-0.4]],[[-0.08,0.05,-0.02],[-1,0.0,-0.4]],[[0.03,0.12,-0.02],[0.3,1,-0.3]],[[-0.04,0.12,0.0],[-0.3,1,0.1]]];
    hs.forEach(([o,d],i) => { b.mat(i===2||i===4||i===7 ? '#f2c214' : '#111114', 0, 0.55); spike(b, o, d, 0.035, 0.075); });
    P.head = b.data();
    // 다리
    b = FP3D.Builder();                                               // 허벅지: 검은 바지 + 회색 판 + 청록 선 + 노랑 표식
    b.mat(...BLK); limb(b, [0,0,0], SK.th, 0.075, 0.08, 0.055, 0.06);
    b.mat(...GRY); b.box([0.045,-0.2,-0.05], [0.03,0.16,0.02], 0.006); b.mat(CY,0,0.3,2,5); b.box([0.04,-0.22,-0.066], [0.006,0.12,0.004]);
    b.mat(...YEL); b.box([-0.04,-0.28,-0.06], [0.018,0.07,0.004], 0.002);
    b.mat('#0e0f12',0.3,0.5); ring(b,[0,-0.12,0],Ym,Zf,0,0.02,0.078,0.082);
    P.thigh = b.data();
    b = FP3D.Builder();                                               // 정강이: 회색 무릎 보호대 + 노랑·청록 + 장화
    b.mat(...BLK); limb(b, [0,0,0], SK.sh, 0.055, 0.06, 0.045, 0.05);
    b.mat(...GRY); b.box([0,-0.02,-0.055], [0.085,0.11,0.03], 0.014); b.mat('#16171b',0.2,0.6); b.box([0,-0.03,-0.072], [0.04,0.05,0.006], 0.004);
    b.mat(...YEL); b.box([0.035,-0.24,-0.05], [0.012,0.08,0.006], 0.002); b.mat(CY,0,0.3,2,5); b.box([-0.035,-0.24,-0.05], [0.006,0.09,0.004]);
    b.mat('#141418',0.3,0.5); limb(b, [0,-0.27,0], 0.16, 0.058, 0.065, 0.06, 0.07);
    b.mat(...YEL); ring(b,[0,-0.3,0],Ym,Zf,0,0.025,0.062,0.068);
    P.shin = b.data();
    b = FP3D.Builder(); b.mat('#141418',0.3,0.5); b.box([0,0.0,-0.045], [0.1,0.075,0.2], 0.03); b.mat(...YEL); b.box([0,-0.045,-0.05], [0.108,0.03,0.22], 0.01); b.mat(CY,0,0.3,2,5); b.box([0.052,0.0,-0.06], [0.004,0.012,0.08]);
    P.foot = b.data();
    // 팔: 재킷 소매(노랑·청록 줄) / 걷어 올린 소매 + 맨팔 / 손가락 없는 장갑
    b = FP3D.Builder(); b.mat(...JK); limb(b, [0,0,0], SK.ua, 0.065, 0.065, 0.06, 0.058);
    b.mat(...YEL); b.box([0.06,-0.14,-0.01], [0.006,0.12,0.03], 0.002); b.mat(CY,0,0.3,2,5); b.box([0.062,-0.2,0.02], [0.004,0.06,0.012]);
    P.upper = b.data();
    b = FP3D.Builder(); b.mat(...GRY); b.box([0,0.02,0], [0.15,0.07,0.14], 0.02);   // 오른 어깨 회색 판 (위팔 위에 덮음)
    b.mat('#ffffff',0,0.5); b.decal([0.076,0.02,0], [0,0,-1], Yp, 0.07, 0.07, RG.tri);
    P.pad = b.data();
    b = FP3D.Builder(); b.mat(...JK); limb(b, [0,0,0], 0.08, 0.065, 0.062, 0.06, 0.058);
    b.mat(SKIN,0,0.6); limb(b, [0,-0.07,0], SK.fa-0.1, 0.046, 0.044, 0.036, 0.034);
    b.mat('#16171b',0.1,0.6); limb(b, [0,-SK.fa+0.04,0], 0.04, 0.04, 0.038, 0.038, 0.036); b.mat(...YEL); ring(b,[0,-SK.fa+0.04,0],Ym,Zf,0,0.015,0.042,0.04);
    P.fore = b.data();
    P.handR = fist(['#16171b',0.1,0.6], YEL); P.handL = P.handR;
    return { SK, P, weapon:'rifle', scale:1.0, extra:{ padR:true } };
  }

  function buildTitan(){
    const SK = { ...SK0, hipY:0.96, hipX:0.12, th:0.45, sh:0.45, waist:1.04, neck:1.6, shX:0.27, shY:1.5, ua:0.31, fa:0.3 };
    const P = {}, ARM = ['#6e737a',0.85,0.42], ARM2 = ['#565b63',0.85,0.45], UND = ['#1d1f25',0.2,0.75], ORG = ['#e0782a',0.4,0.42], BL = '#3d9bff';
    let b;
    b = FP3D.Builder();                                               // 골반: 장갑 치마판 + 벨트(주머니·주황 고리·흰 십자)
    b.mat(...UND); b.lathe([0,-0.12,0], Yp, Zf, [[0,0.17,0.12],[0.2,0.19,0.13]], 10, {smooth:true});
    b.mat('#3b342e',0.3,0.6); ring(b,[0,0.04,0],Yp,Zf,0,0.06,0.2,0.14);
    b.mat(...ORG); b.box([0,0.07,-0.142], [0.07,0.05,0.016], 0.006);
    b.mat(...ARM); b.box([0,-0.06,-0.13], [0.12,0.16,0.03], 0.01);
    b.mat('#4a403a',0.3,0.6); b.box([0.2,-0.02,-0.03], [0.06,0.11,0.12], 0.012); b.box([-0.2,-0.01,-0.04], [0.05,0.09,0.09], 0.012);
    b.mat('#ffffff',0,0.6); b.decal([0.231,-0.02,-0.03], [0,0,-1], Yp, 0.06, 0.06, RG.crossW);
    b.mat(...ORG); b.lathe([0.15,-0.04,-0.12], [0,0,1], Yp, [[0,0.022],[0.008,0.022],[0.008,0.012],[0,0.012]], 10, {smooth:true, cap0:false, cap1:false});
    P.pelvis = b.data();
    b = FP3D.Builder();                                               // 몸통: 두꺼운 가슴판 + 푸른 빛줄 + 주황 장식
    b.mat(...UND); b.lathe([0,0,0], Yp, Zf, [[0,0.17,0.12],[0.25,0.2,0.14],[0.48,0.24,0.15],[0.56,0.1,0.08]], 10, {smooth:true});
    b.mat(...ARM); b.box([0,0.33,-0.07], [0.42,0.26,0.16], 0.05); b.box([0,0.14,-0.08], [0.3,0.16,0.12], 0.04); b.box([0,0.3,0.1], [0.44,0.32,0.14], 0.05);
    b.mat(...ARM2); b.box([0,0.48,-0.02], [0.34,0.08,0.26], 0.03);
    b.mat(BL,0,0.3,2.4,5); for (const s of [-1,1]){ b.box([s*0.09,0.34,-0.152], [0.07,0.012,0.004]); b.box([s*0.14,0.24,-0.152], [0.012,0.08,0.004]); } b.box([0,0.2,-0.142], [0.06,0.012,0.004]);
    b.mat(...ORG); for (const s of [-1,1]) b.box([s*0.19,0.38,-0.12], [0.03,0.04,0.03], 0.006); b.box([0,0.07,-0.12], [0.03,0.03,0.04], 0.006);
    b.mat('#1d1f25',0.4,0.6); b.box([0,0.4,0.18], [0.24,0.26,0.06], 0.02);
    P.torso = b.data();
    b = FP3D.Builder(); head(b, '#d1a07e', RG.faceTitan, 0.098, 0.12, 0.106);   // 머리: 짧은 검은 머리
    b.mat('#0e0c0b',0,0.55); b.lathe([0,0.035,0.01], Yp, Zf, [[0,0.103,0.112],[0.045,0.1,0.11],[0.08,0.07,0.08],[0.1,0,0]], 10, {smooth:true});
    [[[0,0.1,-0.05],[0.2,1,-0.6]],[[0.04,0.1,-0.03],[0.4,1,-0.2]],[[-0.04,0.1,-0.03],[-0.3,1,-0.2]],[[0,0.1,0.03],[0,1,0.4]]].forEach(([o,d]) => spike(b,o,d,0.03,0.05));
    b.mat(...UND); b.lathe([0,-0.13,0.01], Yp, Zf, [[0,0.085,0.08],[0.05,0.075,0.075]], 10, {smooth:true});   // 목 가리개
    P.head = b.data();
    b = FP3D.Builder(); b.mat(...UND); limb(b,[0,0,0],SK.th,0.095,0.1,0.075,0.08);     // 허벅지 장갑
    b.mat(...ARM); b.box([0,-0.2,-0.06], [0.16,0.3,0.06], 0.02); b.box([0.07,-0.18,0.02], [0.04,0.28,0.12], 0.012);
    b.mat(BL,0,0.3,2.4,5); b.box([0.02,-0.2,-0.094], [0.012,0.18,0.004]); b.mat(...ORG); b.box([-0.06,-0.32,-0.08], [0.03,0.03,0.03], 0.006);
    P.thigh = b.data();
    b = FP3D.Builder(); b.mat(...UND); limb(b,[0,0,0],SK.sh,0.075,0.08,0.065,0.07);
    b.mat(...ARM); b.box([0,-0.03,-0.07], [0.15,0.14,0.07], 0.03); b.box([0,-0.25,-0.055], [0.14,0.28,0.07], 0.02); b.box([0,-0.25,0.05], [0.13,0.26,0.05], 0.02);
    b.mat(BL,0,0.3,2.4,5); b.box([0.05,-0.25,-0.092], [0.01,0.16,0.004]); b.mat(...ORG); b.box([-0.07,-0.1,-0.06], [0.02,0.04,0.03], 0.005);
    P.shin = b.data();
    b = FP3D.Builder(); b.mat(...ARM2); b.box([0,0.0,-0.05], [0.15,0.1,0.26], 0.03); b.mat('#2a2c31',0.5,0.6); b.box([0,-0.05,-0.05], [0.16,0.03,0.28], 0.01); b.mat(BL,0,0.3,2,5); b.box([0,0.02,-0.181], [0.06,0.01,0.004]);
    P.foot = b.data();
    b = FP3D.Builder(); b.mat(...UND); limb(b,[0,0,0],SK.ua,0.075,0.075,0.07,0.07);
    b.mat(...ARM); b.box([0,-0.16,0], [0.15,0.18,0.15], 0.03); b.mat(BL,0,0.3,2.2,5); b.box([0.077,-0.16,0], [0.004,0.12,0.012]);
    P.upper = b.data();
    b = FP3D.Builder(); b.mat(...ARM); b.box([0,0.01,0], [0.24,0.15,0.22], 0.05); b.box([0,0.08,0], [0.2,0.06,0.2], 0.03);   // 큰 어깨 판
    b.mat(BL,0,0.3,2.2,5); b.box([0.121,0.0,-0.03], [0.004,0.012,0.12]); b.mat(...ORG); b.box([0.1,-0.06,0.08], [0.03,0.03,0.03], 0.006);
    P.pad = b.data();
    b = FP3D.Builder(); b.mat(...ARM); b.box([0,0.01,0], [0.24,0.15,0.22], 0.05); b.box([0,0.08,0], [0.2,0.06,0.2], 0.03);
    b.mat('#ffffff',0,0.6); b.decal([-0.121,0.0,0.0], [0,0,1], Yp, 0.12, 0.08, RG.flag);    // 왼 어깨 태극기
    P.padL = b.data();
    b = FP3D.Builder(); b.mat(...ARM2); limb(b,[0,0,0],SK.fa,0.08,0.08,0.07,0.07);          // 팔뚝 장갑 + 큰 손목
    b.mat(...ARM); b.box([0,-0.14,-0.03], [0.15,0.2,0.07], 0.02); b.mat(BL,0,0.3,2.2,5); ring(b,[0,-SK.fa+0.03,0],Ym,Zf,0,0.015,0.084,0.084); b.mat(...ORG); b.box([0.075,-0.06,0], [0.02,0.04,0.04], 0.005);
    P.fore = b.data();
    P.handR = fist(['#3a3d43',0.7,0.45], ORG); P.handL = P.handR; P.handOpen = fist(['#3a3d43',0.7,0.45], ORG, true);
    return { SK, P, weapon:'hammer', scale:1.1 };
  }

  function buildMedi(){
    const SK = { ...SK0, hipY:0.9, hipX:0.085, th:0.42, sh:0.42, waist:0.98, neck:1.44, shX:0.165, shY:1.38, ua:0.28, fa:0.26 };
    const P = {}, NAV = ['#1e2440',0.2,0.6], WHT = ['#e8ecf2',0.2,0.4], TL = '#3fe3d8', RED = ['#e0404a',0.2,0.5];
    let b;
    b = FP3D.Builder();                                               // 골반: 남색 슈트 + 벨트 + 금 버클 + 허벅지 주머니
    b.mat(...NAV); b.lathe([0,-0.1,0], Yp, Zf, [[0,0.14,0.1],[0.14,0.15,0.1],[0.2,0.13,0.09]], 10, {smooth:true});
    b.mat('#121318',0.4,0.5); ring(b,[0,0.06,0],Yp,Zf,0,0.035,0.145,0.1); b.mat('#c9a040',1,0.3); b.box([0,0.077,-0.1], [0.045,0.03,0.01], 0.004);
    P.pelvis = b.data();
    b = FP3D.Builder();                                               // 코트 자락 (허리에서 무릎 아래까지, 걸을 때 흔들림)
    b.mat(...WHT);
    for (const [x,z,ry,w] of [[0,0.11,0,0.24],[0.13,0.02,-1.25,0.16],[-0.13,0.02,1.25,0.16]])
      b.at(FP3D.V.rotY(ry), [x,0,z], () => { b.poly([[-w/2,0,0],[w/2,0,0],[w/2*1.25,-0.6,0.07],[-w/2*1.25,-0.6,0.07]], [0,-0.3,-1]); b.mat(...NAV); b.poly([[-w/2,0,-0.004],[w/2,0,-0.004],[w/2*1.25,-0.6,0.066],[-w/2*1.25,-0.6,0.066]], [0,-0.3,1]); b.mat(TL,0,0.3,1.6,5); b.box([0,-0.58,0.072],[w*1.2,0.02,0.004]); b.mat(...WHT); });
    P.coat = b.data();
    b = FP3D.Builder();                                               // 몸통: 남색 슈트(청록 V선) + 흰 재킷 + 높은 깃 + 오른 어깨 흰 판(빨간 줄)
    b.mat(...NAV); b.lathe([0,0,0], Yp, Zf, [[0,0.13,0.09],[0.15,0.12,0.085],[0.32,0.15,0.1],[0.44,0.15,0.09],[0.5,0.06,0.05]], 10, {smooth:true});
    b.mat(TL,0,0.3,2.0,5); for (const s of [-1,1]) b.at(FP3D.V.rotZ(s*0.5), [s*0.04,0.36,-0.097], () => b.box([0,0,0],[0.008,0.12,0.004]));
    b.mat(...WHT); for (const s of [-1,1]){ b.box([s*0.12,0.3,-0.06], [0.06,0.36,0.05], 0.015); b.box([s*0.135,0.3,0.03], [0.05,0.36,0.14], 0.015); }
    b.box([0,0.3,0.095], [0.26,0.36,0.03], 0.012);
    b.mat(...WHT); for (const s of [-1,1]) b.box([s*0.08,0.5,0], [0.03,0.12,0.13], 0.01); b.mat(TL,0,0.3,1.8,5); for (const s of [-1,1]) b.box([s*0.065,0.5,-0.02], [0.004,0.1,0.1]);
    b.mat('#121318',0.3,0.5); for (const s of [-1,1]) b.box([s*0.07,0.3,-0.093], [0.02,0.34,0.006]);
    P.torso = b.data();
    b = FP3D.Builder(); head(b, '#f0cbb2', RG.faceMedi, 0.088, 0.112, 0.098);  // 머리: 뒤로 묶은 머리 + 청록 브릿지 + 옆머리
    b.mat('#121014',0,0.5); b.lathe([0,0.03,0.012], Yp, Zf, [[-0.02,0.097,0.104],[0.04,0.094,0.102],[0.08,0.068,0.076],[0.1,0,0]], 10, {smooth:true});
    for (const s of [-1,1]){ b.box([s*0.082,-0.02,-0.03], [0.022,0.1,0.05], 0.01); }
    b.at(FP3D.V.rotX(-0.5), [0,0.05,0.1], () => { b.lathe([0,0,0], Ym, Zf, [[0,0.03,0.03],[0.08,0.035,0.03],[0.18,0.012,0.012]], 8, {smooth:true}); });
    b.mat(TL,0,0.3,1.2,5); b.box([0.05,0.06,-0.07], [0.012,0.06,0.02], 0.004); b.at(FP3D.V.rotX(-0.5), [0.02,0.05,0.1], () => b.box([0,-0.08,0.03],[0.01,0.12,0.01]));
    P.head = b.data();
    b = FP3D.Builder(); b.mat(...NAV); limb(b,[0,0,0],SK.th,0.07,0.075,0.05,0.055);
    b.mat(TL,0,0.3,2.0,5); b.box([0.05,-0.24,-0.04], [0.006,0.14,0.004]); b.mat('#121318',0.3,0.5); ring(b,[0,-0.14,0],Ym,Zf,0,0.025,0.074,0.078);
    P.thigh = b.data();
    b = FP3D.Builder(); b.mat(...NAV); limb(b,[0,0,0],SK.sh,0.05,0.055,0.04,0.045);
    b.mat('#2a2f45',0.5,0.4); b.box([0,-0.03,-0.05], [0.07,0.1,0.03], 0.014); b.mat(TL,0,0.3,2.0,5); b.box([0.03,-0.22,-0.045], [0.004,0.12,0.004]); b.mat(...RED); b.box([-0.03,-0.2,-0.045],[0.004,0.08,0.004]);
    b.mat('#1e2440',0.3,0.5); limb(b,[0,-0.27,0],0.15,0.05,0.056,0.052,0.06); b.mat(...WHT); ring(b,[0,-0.26,0],Ym,Zf,0,0.03,0.055,0.06);
    P.shin = b.data();
    b = FP3D.Builder(); b.mat('#1e2440',0.3,0.5); b.box([0,0,-0.04], [0.085,0.07,0.19], 0.028); b.mat(...WHT); b.box([0,-0.042,-0.045], [0.092,0.024,0.2], 0.008); b.mat(TL,0,0.3,2,5); b.box([0.044,0.0,-0.06],[0.004,0.01,0.07]);
    P.foot = b.data();
    b = FP3D.Builder(); b.mat(...NAV); limb(b,[0,0,0],SK.ua,0.055,0.055,0.048,0.048); b.mat(TL,0,0.3,1.8,5); b.box([0.052,-0.15,0], [0.004,0.14,0.01]);
    P.upper = b.data();
    b = FP3D.Builder(); b.mat(...WHT); b.box([0,0.02,0], [0.13,0.07,0.13], 0.025); b.mat(...RED); b.box([0,-0.01,-0.066],[0.13,0.02,0.004]); b.mat(TL,0,0.3,1.8,5); b.box([0.066,0.03,0],[0.004,0.01,0.09]);
    P.pad = b.data();
    b = FP3D.Builder(); b.mat(...NAV); limb(b,[0,0,0],SK.fa,0.048,0.048,0.038,0.038); b.mat(...WHT); ring(b,[0,-SK.fa+0.06,0],Ym,Zf,0,0.04,0.046,0.046); b.mat(...RED); ring(b,[0,-SK.fa+0.07,0],Ym,Zf,0,0.01,0.048,0.048);
    P.fore = b.data();
    P.handR = fist(['#121318',0.1,0.6], null); P.handL = P.handR;
    // 허벅지 주머니(빨간 십자) — 허벅지에 붙여 그림
    b = FP3D.Builder(); b.mat('#22273d',0.3,0.5); b.box([0,0,0], [0.04,0.1,0.075], 0.01); b.mat('#ffffff',0,0.6); b.decal([0.0205,0,0], [0,0,-1], Yp, 0.05, 0.05, RG.cross);
    P.pouch = b.data();
    return { SK, P, weapon:'sniper', scale:0.97 };
  }

  function buildKage(){
    const SK = { ...SK0, hipX:0.11, shX:0.22, shY:1.44, neck:1.52 };
    const P = {}, NV = ['#1d2b4a',0.55,0.3], NV2 = ['#24365c',0.55,0.3], BK = ['#121318',0.5,0.45], GD = ['#c9a040',1,0.3], GR = '#36f0a8', CORD = ['#2a4a8c',0,0.7];
    let b;
    b = FP3D.Builder();                                               // 골반: 남색 끈 허리띠 + 술 + 쿠사즈리(허리 아래 판)
    b.mat(...BK); b.lathe([0,-0.1,0], Yp, Zf, [[0,0.15,0.11],[0.2,0.16,0.11]], 10, {smooth:true});
    b.mat(...CORD); for (let i=0;i<3;i++) ring(b,[0,0.02+i*0.022,0],Yp,Zf,0,0.02,0.17,0.125,12);
    b.box([0.06,-0.04,-0.13], [0.02,0.12,0.02], 0.008); b.box([0.09,-0.05,-0.125], [0.02,0.1,0.02], 0.008);
    const tasset = (x, z, ry, w, len, mon) => b.at(FP3D.V.rotY(ry), [x,-0.02,z], () => {
      for (let i=0;i<4;i++){ b.mat(...(i%2?NV:NV2)); b.box([0,-0.04-i*len/4,0.008*i], [w,len/4+0.01,0.018], 0.005); b.mat(...GD); b.box([0,-0.04-i*len/4-len/8,0.008*i-0.01], [w,0.008,0.004]); }
      if (mon){ b.mat('#ffffff',0.3,0.4); b.decal([0,-0.04-len*0.45,-0.03], [-1,0,0], Yp, w*0.7, w*0.7, RG.mon); } });
    tasset(0,-0.13,0,0.16,0.3,true); tasset(0.15,-0.06,-1.0,0.15,0.28); tasset(-0.15,-0.06,1.0,0.15,0.28); tasset(0,0.13,Math.PI,0.22,0.28);
    P.pelvis = b.data();
    b = FP3D.Builder();                                               // 몸통(도): 가로 판을 겹친 남색 옻칠 + 금 테 + 가슴 문장 + 초록 빛
    b.mat(...BK); b.lathe([0,0,0], Yp, Zf, [[0,0.16,0.11],[0.45,0.2,0.13],[0.52,0.08,0.07]], 10, {smooth:true});
    for (let i=0;i<5;i++){ b.mat(...(i%2?NV:NV2)); b.lathe([0,0.05+i*0.075,0], Yp, Zf, [[0,0.175+i*0.008,0.125],[0.07,0.18+i*0.008,0.128]], 12, {smooth:true}); b.mat(...GD); ring(b,[0,0.05+i*0.075+0.07,0],Yp,Zf,0,0.006,0.183+i*0.008,0.13,12); }
    b.mat(...NV); b.box([0,0.33,-0.12], [0.26,0.24,0.03], 0.02); b.mat(...GD); b.box([0,0.45,-0.12],[0.27,0.012,0.034]); b.box([0,0.21,-0.12],[0.27,0.012,0.034]);
    b.mat('#ffffff',0.3,0.4); b.decal([0,0.33,-0.1365], [-1,0,0], Yp, 0.12, 0.12, RG.mon);
    b.mat(GR,0,0.3,2.2,5); for (const s of [-1,1]) b.box([s*0.15,0.4,-0.1], [0.02,0.02,0.01], 0.004);
    b.mat(...BK); b.box([0,0.5,0], [0.3,0.06,0.2], 0.02);
    for (const s of [-1,1]){ b.mat(...CORD); b.box([s*0.06,0.42,-0.128],[0.015,0.04,0.015],0.006); }
    P.torso = b.data();
    b = FP3D.Builder();                                               // 머리: 투구(카부토) + 금 초승달 뿔 + 목 가리개 + 가면(초록 눈)
    b.mat('#0d0f14',0.5,0.4); b.lathe([0,0.005,0], Yp, Zf, [[-0.12,0,0],[-0.1,0.07,0.07],[0,0.095,0.1],[0.1,0.06,0.06],[0.125,0,0]], 10, {smooth:true});
    b.mat('#ffffff',0,0.5,1.6); facePatch(b, RG.maskKage, 0.095, 0.1, -0.11, 0.06, 0.82);
    b.mat(...NV); b.lathe([0,0.04,0.005], Yp, Zf, [[0,0.118,0.125],[0.05,0.115,0.12],[0.1,0.08,0.085],[0.125,0.02,0.02]], 12, {smooth:true});   // 투구 사발
    b.mat(...GD); ring(b,[0,0.04,0.005],Yp,Zf,0,0.014,0.122,0.128,12);
    for (let i=0;i<3;i++){ b.mat(...(i%2?NV2:NV)); b.lathe([0,0.04-i*0.045,0.02], Ym, Zf, [[0,0.13+i*0.03,0.13+i*0.03],[0.05,0.15+i*0.03,0.15+i*0.03]], 12, {smooth:true, cap0:false, cap1:false}); b.mat(...GD); ring(b,[0,0.04-i*0.045,0.02],Ym,Zf,0.045,0.052,0.152+i*0.03,0.152+i*0.03,12); }
    for (const s of [-1,1]){ b.mat(...NV); b.at(FP3D.V.rotY(s*0.5), [s*0.12,0.02,-0.07], () => { b.box([0,0,0],[0.06,0.07,0.012],0.008); b.mat(...GD); b.box([0,0,-0.008],[0.064,0.074,0.004]); }); }
    b.mat(...GD); b.box([0,0.09,-0.12], [0.03,0.03,0.016], 0.006);                     // 앞 장식 받침 + 문장
    b.mat('#ffffff',0.3,0.4); b.decal([0,0.09,-0.129], [-1,0,0], Yp, 0.03, 0.03, RG.mon);
    for (const s of [-1,1]){ b.mat(...GD); b.at(FP3D.V.rotZ(-s*0.55), [s*0.015,0.1,-0.12], () => { b.box([0,0.05,0],[0.02,0.1,0.008],0.003); b.at(FP3D.V.rotZ(s*0.75), [0,0.1,0], () => b.box([0,0.025,0],[0.018,0.055,0.008],0.003)); }); }
    P.head = b.data();
    b = FP3D.Builder(); b.mat(...BK); limb(b,[0,0,0],SK.th,0.08,0.085,0.06,0.065);   // 허벅지(하이다테): 작은 판
    for (let i=0;i<3;i++){ b.mat(...NV); b.box([0,-0.07-i*0.09,-0.07], [0.14,0.08,0.02], 0.006); b.mat(...GD); b.box([0,-0.11-i*0.09,-0.08],[0.14,0.006,0.004]); }
    P.thigh = b.data();
    b = FP3D.Builder(); b.mat(...BK); limb(b,[0,0,0],SK.sh,0.06,0.065,0.05,0.055);   // 정강이(스네아테) + 무릎 + 초록 빛
    b.mat(...NV); b.box([0,-0.02,-0.06], [0.1,0.1,0.04], 0.02); b.box([0,-0.24,-0.05], [0.11,0.3,0.035], 0.012); b.mat(...GD); b.box([0,-0.1,-0.069],[0.11,0.01,0.004]); b.box([0,-0.38,-0.069],[0.11,0.01,0.004]);
    b.mat(GR,0,0.3,2.2,5); b.box([0,-0.02,-0.082], [0.02,0.02,0.004]);
    P.shin = b.data();
    b = FP3D.Builder(); b.mat(...BK); b.box([0,0,-0.045], [0.1,0.075,0.2], 0.025); b.mat(...GD); b.box([0,0.03,-0.1], [0.08,0.01,0.08], 0.003);
    P.foot = b.data();
    b = FP3D.Builder(); b.mat(...BK); limb(b,[0,0,0],SK.ua,0.06,0.06,0.052,0.052);
    P.upper = b.data();
    b = FP3D.Builder();                                               // 소데 (어깨 판 여러 겹)
    for (let i=0;i<5;i++){ b.mat(...(i%2?NV:NV2)); b.box([0.03,-0.02-i*0.045,0.0], [0.05,0.05,0.2+i*0.008], 0.008); b.mat(...GD); b.box([0.057,-0.045-i*0.045,0],[0.004,0.006,0.2+i*0.008]); }
    b.mat(GR,0,0.3,2.2,5); b.box([0.058,0.0,-0.06],[0.004,0.02,0.02]);
    P.pad = b.data();
    b = FP3D.Builder(); b.mat(...BK); limb(b,[0,0,0],SK.fa,0.052,0.052,0.042,0.042);   // 코테 (팔 토시)
    for (let i=0;i<3;i++){ b.mat(...NV); b.box([0,-0.05-i*0.07,-0.035],[0.08,0.06,0.025],0.006); } b.mat(...GD); ring(b,[0,-SK.fa+0.04,0],Ym,Zf,0,0.015,0.047,0.047);
    b.mat(GR,0,0.3,2.2,5); b.box([0,-0.12,-0.05],[0.015,0.015,0.004]);
    P.fore = b.data();
    P.handR = fist(['#121318',0.5,0.45], GD); P.handL = P.handR; P.handOpen = fist(['#121318',0.5,0.45], GD, true);
    return { SK, P, weapon:'katana', scale:1.0 };
  }

  function load(){
    if (st.ready || st.failed) return;
    try {
      if (!FP3D.init()) throw new Error('WebGL2 없음');
      st.atlasCv = paintAtlas(); st.tex = FP3D.texture(st.atlasCv);
      const up = h => { const o = { ...h, M:{} }; for (const k in h.P) o.M[k] = FP3D.mesh(h.P[k]); return o; };
      st.H = { spark:up(buildSpark()), titan:up(buildTitan()), medi:up(buildMedi()), kage:up(buildKage()) };
      st.katana = FP3D.mesh(katana()); st.saya = FP3D.mesh(saya()); st.drone = FP3D.mesh(drone());
      st.ready = true;
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (st.ready){ st.atlasCv = paintAtlas(); st.tex = FP3D.texture(st.atlasCv, st.tex); } });
    } catch(e){ st.failed = true; console.warn('[Heroes3D] 3D 영웅을 준비하지 못했습니다:', e && e.message); }
  }

  // ── 자세 계산 ─────────────────────────────────────────────────
  const L3 = (a, b, u) => [a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u, a[2]+(b[2]-a[2])*u];
  const sm = u => { u = Math.max(0, Math.min(1, u)); return u*u*(3-2*u); };
  // 무기 자세: 손잡이(grip) 자리 g를 몸 좌표 p에 놓고, 무기의 y축 = d, 무기의 -z축이 f 쪽을 보게
  const wp = (p, d, f) => FP3D.pose(p, d, f);
  function ik(S, Wt, L1, L2, hint){
    const { sub, add, mul, len, norm, orth } = V();
    let v = sub(Wt, S), d = len(v); const mx = (L1+L2)*0.995, mn = Math.abs(L1-L2)+0.02;
    d = Math.max(mn, Math.min(mx, d)); const dir = norm(v);
    const a = (L1*L1-L2*L2+d*d)/(2*d), h = Math.sqrt(Math.max(0, L1*L1-a*a));
    return { E: add(add(S, mul(dir, a)), mul(orth(hint, dir), h)), W: add(S, mul(dir, d)) };
  }
  // 영웅마다 무기 자세 (몸 좌표, 미터). 각각 [손잡이 위치, 무기 y축, 무기가 향하는 앞(-z)]
  //  총: y축 = 총 위, 앞 = 총구.  망치: y축 = 자루(머리 쪽), 앞 = 타격면.  칼: y축 = 칼끝 쪽, 앞 = 날
  const POSE = {
    spark: { LOW:[[0.14,1.1,-0.22],[0.15,1,0.1],[-0.2,-0.25,-1]], AIM:[[0.12,1.33,-0.22],[0,1,0],[0,0,-1]] },
    medi:  { LOW:[[0.13,1.08,-0.16],[0.2,1,0.1],[-0.25,-0.3,-1]], AIM:[[0.1,1.3,-0.18],[0,1,0],[0,0,-1]] },
    titan: { IDLE:[[0.33,0.96,-0.06],[0.18,-1,-0.25],[0.15,0,-1]], UP:[[0.16,1.62,0.02],[0.15,0.75,0.75],[0,0.7,-0.6]], HIT:[[0.04,1.08,-0.46],[0.0,-0.35,-1],[0,-1,0.2]] },
    kage:  { IDLE:[[0.03,1.12,-0.3],[0,0.62,-1],[0,-1,-0.5]], UP:[[0.18,1.66,-0.04],[-0.2,0.7,0.75],[0,0.6,-0.8]], CUT:[[-0.16,0.98,-0.36],[-0.65,-0.45,-0.65],[-0.6,-0.6,0.3]],
             HIP:[[-0.22,1.0,-0.1],[-0.25,-0.05,1],[0,-1,0]], SWEEP:[[0.28,1.08,-0.32],[1,0.02,-0.4],[0.3,0,-1]] },
  };
  const PADS = { spark:[1], titan:[1,-1], kage:[1,-1], medi:[-1] };   // 어깨 판이 붙는 쪽 (1 오른쪽, -1 왼쪽)
  const GRIP = { titan:[[0,0.345,0],[0,0.135,0]], kage:[[0,-0.05,0],[0,-0.2,0]] };   // [오른손, 왼손] 무기 좌표

  // 한 영웅의 그릴 목록. 좌표: 맵 축(x, 높이, y)으로 맞춘 '뿌리 기준' 공간 — 원점 = 영웅 발밑, 단위 맵 칸
  //  a: modes.js의 아군 {hero, x, y, face, atkT, skillT, skillEnd, dash, aim} , now: ms
  //  돌려주는 값: { items, E, marks:{muzzle:[x,h,y] 맵 좌표 (뿌리 기준 아님), head} }
  function build(a, now, fall){
    const { add, sub, mul, mv, norm, orth, cross, rotX, rotY, rotZ, matFromQuat, quatFromMat, slerp } = V();
    const id = a.hero.id, H = st.H[id]; if (!H) return null;
    const SK = H.SK, M = H.M, s = HERO_SCALE*H.scale;
    // 움직임 상태 (걸음 위상·몸 방향을 부드럽게)
    const A = a.anim || (a.anim = { yaw: a.face || 0, ph: 0, px: a.x, py: a.y, spd: 0, t: now, sway: 0 });
    const dt = Math.max(1, Math.min(60, now-A.t)); A.t = now;
    const mvd = Math.hypot(a.x-A.px, a.y-A.py); A.px = a.x; A.py = a.y;
    A.spd += (Math.min(3, mvd/dt*1000)-A.spd)*Math.min(1, dt/120);
    A.ph += mvd/0.5*Math.PI*2;
    let ty = a.face ?? A.yaw, dy = ty-A.yaw; while (dy > Math.PI) dy -= 2*Math.PI; while (dy < -Math.PI) dy += 2*Math.PI;
    A.yaw += dy*Math.min(1, dt/90);
    const walk = Math.min(1, A.spd/0.9), ph = A.ph, breath = Math.sin(now*0.0021+a.x);
    const atk = a.atkT ? (now-a.atkT) : 1e9, sk = a.skillT ? (now-a.skillT) : 1e9, skOn = a.skillEnd && now < a.skillEnd;
    // ── 무기 자세 + 몸 자세 ──
    let W, lean = 0.04*walk, twist = 0, crouch = 0, stance = 0, leftFree = null, rightFree = null, handOpenL = false, kick = 0, flash = 0, glow6 = 1, dashOff = 0;
    const P = POSE[id], pq = k => wp(...P[k]);
    if (id === 'spark' || id === 'medi'){
      const aim = (a.aimT && now-a.aimT < 1400) || atk < 900 ? 1 : 0;
      A.aim = (A.aim ?? 0) + (aim-(A.aim ?? 0))*Math.min(1, dt/(aim ? 90 : 260));
      W = FP3D.mix(pq('LOW'), pq('AIM'), sm(A.aim));
      const rd = id === 'spark' ? 90 : 260;
      if (atk < rd){ kick = 1-atk/rd; }
      if (sk < 300){ kick = Math.max(kick, (1-sk/300)*1.4); }                     // 미사일 발사 반동
      W = { p: add(W.p, [0, kick*0.012, kick*(id === 'spark' ? 0.035 : 0.06)]), q: W.q };
      if (kick){ const R0 = matFromQuat(W.q), R1 = [R0[0], R0[1], R0[2]].map(c => mv(rotX(-kick*(id === 'spark' ? 0.08 : 0.16)), c)); W = { p: W.p, q: quatFromMat(R1) }; }
      flash = atk < 70 ? 1-atk/70 : 0;
      lean += 0.06*A.aim;
      if (id === 'medi' && skOn) glow6 = 2.2+0.6*Math.sin(now*0.02);
    } else if (id === 'titan'){
      W = pq('IDLE');
      W = { p: add(W.p, [0, breath*0.006, 0]), q: W.q };
      const D = 600;
      if (atk < D){                                                   // 두 손으로 머리 위로 들었다가 앞으로 내려찍기
        const u = atk/D;
        if (u < 0.35) W = FP3D.mix(pq('IDLE'), pq('UP'), sm(u/0.35));
        else if (u < 0.55) W = FP3D.mix(pq('UP'), pq('HIT'), Math.pow((u-0.35)/0.2, 2));
        else W = FP3D.mix(pq('HIT'), pq('IDLE'), sm((u-0.55)/0.45));
        crouch = Math.sin(Math.min(1, u/0.6)*Math.PI)*0.06; lean += Math.sin(Math.min(1, u/0.6)*Math.PI)*0.18;
      }
      if (skOn || sk < 250){ const k = skOn ? Math.min(1, sk/250) : 1-sk/250; leftFree = { p: L3([-0.3,0.95,0.02], [-0.42,1.42,-0.5], sm(k)), axis: [0,1,0], palm: true }; handOpenL = k > 0.4; }
    } else {                                                          // kage
      W = pq('IDLE');
      W = { p: add(W.p, [0, breath*0.005, 0]), q: W.q };
      const D = 500;
      if (atk < D){                                                   // 게사기리: 오른쪽 어깨 위로 들어 왼쪽 아래로 사선 베기
        const u = atk/D;
        if (u < 0.3) W = FP3D.mix(pq('IDLE'), pq('UP'), sm(u/0.3));
        else if (u < 0.52) W = FP3D.mix(pq('UP'), pq('CUT'), Math.pow((u-0.3)/0.22, 2));
        else W = FP3D.mix(pq('CUT'), pq('IDLE'), sm((u-0.52)/0.48));
        twist = Math.sin(Math.min(1, u/0.55)*Math.PI)*0.35; lean += 0.12*Math.sin(Math.min(1,u/0.55)*Math.PI);
      }
      const SD = 900;
      if (sk < SD){                                                   // 거합: 허리로 당겨 → 돌진하며 가로베기 → 한 손으로 뻗은 끝 자세 → 중단세
        const u = sk/SD;
        if (u < 0.22) W = FP3D.mix(pq('IDLE'), pq('HIP'), sm(u/0.22));
        else if (u < 0.34) W = pq('HIP');
        else if (u < 0.44) W = FP3D.mix(pq('HIP'), pq('SWEEP'), Math.pow((u-0.34)/0.1, 1.6));
        else if (u < 0.8) W = pq('SWEEP');
        else W = FP3D.mix(pq('SWEEP'), pq('IDLE'), sm((u-0.8)/0.2));
        const low = u < 0.85 ? sm(Math.min(1, u/0.2)) : 1-sm((u-0.85)/0.15);
        crouch = 0.16*low; stance = 0.22*low; twist = (u < 0.34 ? -0.5*sm(u/0.22) : u < 0.8 ? 0.55 : 0.55*(1-sm((u-0.8)/0.2)));
        if (u > 0.4 && u < 0.85) leftFree = { p: [-0.62,1.42,-0.12], axis: [0,0,-1], palm: true }, handOpenL = true;
        glow6 = u > 0.3 && u < 0.7 ? 3.5 : 1.6;
        dashOff = u > 0.34 && u < 0.62 ? Math.sin((u-0.34)/0.28*Math.PI) : 0;
      }
    }
    // ── 다리 (걷기 + 자세) → 골반 높이 보정 ──
    const legs = [];
    for (const side of [1,-1]){
      const sw = walk*0.45*Math.sin(ph + (side > 0 ? 0 : Math.PI)), kn = walk*0.7*Math.max(0, Math.sin(ph + (side > 0 ? 0 : Math.PI) + 1.4)) + crouch*2.2;
      const ab = side*(0.04 + stance*0.6), Rt = rotZ(-ab), Rth = [rotX(sw + crouch*1.0)].map(R => R.map(c => mv(Rt, c)))[0];
      const hip = [side*SK.hipX, SK.hipY, 0], knee = add(hip, mv(Rth, [0,-SK.th,0]));
      const Rsh = rotX(-kn).map(c => mv(Rth, c)), ank = add(knee, mv(Rsh, [0,-SK.sh,0]));
      legs.push({ side, hip, Rth, knee, Rsh, ank });
    }
    const drop = Math.min(legs[0].ank[1], legs[1].ank[1]) - SK.ank;   // 낮은 발이 바닥에 닿게
    const bob = -drop + (walk ? Math.abs(Math.sin(ph))*0.012*walk : 0) + breath*0.004;
    for (const L of legs){ L.hip[1] += bob; L.knee[1] += bob; L.ank[1] += bob; }
    // ── 몸통·머리 ──
    const Rtor = rotY(twist).map(c => mv(rotX(-lean), c));
    const waist = [0, SK.waist+bob, 0];
    const tp = q => add(waist, mv(Rtor, sub(q, [0, SK.waist, 0])));   // 서 있는 자세의 몸 좌표 → 몸통이 기울고 돈 자리
    const neck = tp([0, SK.neck, 0]);
    const Rhead = rotX(0.05*A.aim || 0).map(c => mv(Rtor, c));
    // 무기도 몸통을 따라 돎 (몸통 기준 자세)
    const Wr = matFromQuat(W.q).map(c => mv(Rtor, c)), Wp = tp(W.p);
    const items = [];
    const put = (m, R, T, tex) => items.push({ m, R, T, tex });
    put(M.pelvis, rotY(twist*0.3), [0, SK.hipY+bob, 0]);
    if (M.coat){ const sw = Math.sin(ph)*0.08*walk + 0.06*walk; put(M.coat, rotX(sw), [0, SK.hipY+bob+0.06, 0]); }
    put(M.torso, Rtor, waist);
    put(M.head, Rhead, neck);
    for (const L of legs){
      put(M.thigh, L.Rth, L.hip); put(M.shin, L.Rsh, L.knee);
      put(M.foot, rotY(twist*0.2), L.ank);
      if (M.pouch) put(M.pouch, L.Rth, add(L.hip, mv(L.Rth, [L.side*0.075, -0.14, -0.01])));
    }
    // ── 팔 (IK) ──
    const grips = id === 'spark' ? (() => { const G = Guns3D.RIFLE, gy = mv(rotX(G.gripRot), [0,1,0]); return [[add(G.grip, mul(gy,-0.058)), gy], [G.fore, [0,0,-1]]]; })()
                : id === 'medi' ? (() => { const G = Guns3D.SNIPER, gy = mv(rotX(G.gripRot), [0,1,0]); return [[add(G.grip, mul(gy,-0.058)), gy], [G.fore, [0,0,-1]]]; })()
                : [[GRIP[id][0], [0,1,0]], [GRIP[id][1], [0,1,0]]];
    // 무기 원점: 오른손 손잡이 자리가 Wp에 오도록
    const W0 = sub(Wp, mv(Wr, grips[0][0])), wAt = q => add(W0, mv(Wr, q)), wDir = q => norm(mv(Wr, q));
    // 망치는 한 손(오른손)만 쥐고 있을 때 왼손이 자유롭다 (대기 자세)
    const oneHand = id === 'titan' && !(atk < 600);
    const kageOne = id === 'kage' && sk < 900 && sk/900 > 0.4 && sk/900 < 0.85;
    for (const side of [1,-1]){
      const S = tp([side*SK.shX, SK.shY, 0]);
      let target, axis, open = false;
      if (side < 0 && (leftFree || oneHand || kageOne)){
        const f = leftFree || { p: [-SK.shX-0.08, SK.hipY+0.02+bob, 0.02], axis: [0,1,0] };
        target = side < 0 && !leftFree ? tp(f.p) : add([0,bob,0], f.p); axis = f.axis; open = handOpenL;
      } else { const g = grips[side > 0 ? 0 : 1]; target = wAt(g[0]); axis = wDir(g[1]); }
      const hint = [side*0.7, -0.6, 0.35];
      const r = ik(S, target, SK.ua, SK.fa, hint);
      const Yu = norm(sub(S, r.E)), Xu = orth([side,0,0], Yu), Zu = cross(Xu, Yu);
      const Yf = norm(sub(r.E, r.W)), Xf = orth([side,0,0], Yf), Zf2 = cross(Xf, Yf);
      put(M.upper, [Xu, Yu, Zu], S);
      if (PADS[id].includes(side)) put(side < 0 && M.padL ? M.padL : M.pad, side > 0 ? [Xu, Yu, Zu] : [mul(Xu,-1), Yu, mul(Zu,-1)], S);   // 왼쪽은 거울처럼 돌려 붙임
      put(M.fore, [Xf, Yf, Zf2], r.E);
      const Yh = norm(axis), Xh = orth(sub(r.E, r.W), Yh), Zh = cross(Xh, Yh);
      put(open && M.handOpen ? M.handOpen : M.handR, [Xh, Yh, Zh], r.W);
    }
    // ── 무기 ──
    const g = id === 'spark' ? Guns3D.parts && Guns3D.parts().rifle : id === 'medi' ? Guns3D.parts && Guns3D.parts().sniper : null;
    let muzzle = null;
    if (g){
      put(g.body, Wr, W0, g.tex); put(g.mag, Wr, wAt(id === 'spark' ? Guns3D.RIFLE.mag : Guns3D.SNIPER.mag), g.tex);
      if (id === 'spark'){ for (const [x,y] of Guns3D.RIFLE.tubes) if (!(sk < 2500)) put(g.missile, Wr, wAt([x, y, -0.292]), g.tex); }
      else put(g.bolt, Wr, W0, g.tex);
      muzzle = wAt(id === 'spark' ? Guns3D.RIFLE.muzzle : Guns3D.SNIPER.muzzle);
    } else if (id === 'titan'){ const T = Titan3D.parts && Titan3D.parts(); if (T) put(T.hammer, Wr, W0, T.tex); muzzle = wAt([0, 0.7, -0.27]); }
    else { put(st.katana, Wr, W0); put(st.saya, rotZ(-1.2).map(c => mv(rotY(0.2), c)).map(c => mv(Rtor, c)), tp([-0.16, 1.02, -0.02])); muzzle = wAt([0, 0.6, 0.02]); }
    if (id === 'medi'){                                                // 치료 드론: 왼쪽 어깨 위에서 둥실
      const dp = tp([-0.42, 1.72+Math.sin(now*0.003)*0.03, 0.05]);
      put(st.drone, rotY(Math.sin(now*0.0012)*0.4), dp);
    }
    // ── 뿌리 변환: 몸 좌표(미터) → 맵 축(칸), 영웅이 보는 방향으로 돌림 + 쓰러짐 ──
    const fx = Math.cos(A.yaw), fz = Math.sin(A.yaw), Ry = [[-fz,0,fx],[0,1,0],[-fx,0,-fz]];
    let Rr = Ry; if (fall){ const f = fall*fall*1.45; Rr = [[1,0,0],[0,Math.cos(f),Math.sin(f)],[0,-Math.sin(f),Math.cos(f)]].map(c => mv(Ry, c)); }
    const dash = dashOff*1.4/s;                                       // 거합 돌진 (모델 미터 단위로 앞으로)
    const out = items.map(it => ({ m: it.m, tex: it.tex || st.tex, R: it.R.map(c => mul(mv(Rr, c), s)), T: mul(mv(Rr, add(it.T, [0, fall ? -0.25*fall*fall : 0, -dash])), s) }));
    const toMap = q => { const v = mul(mv(Rr, add(q, [0,0,-dash])), s); return [a.x+v[0], v[1], a.y+v[2]]; };
    return { items: out, E: [1,1,1,1,0, 1, glow6, id === 'medi' && skOn ? 2.4 : 1.2], marks: { muzzle: muzzle && toMap(muzzle), head: toMap(add(neck,[0,0.2,0])), flash, kick } };
  }

  return { load, build, HERO_SCALE, get ready(){ return st.ready; }, get failed(){ return st.failed; } };
})();
