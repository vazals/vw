/*
 * Stilisiertes 3D-Modell eines VW Golf 8 (eigene Umsetzung, three.js r187).
 * Grundlage: Seitenkontur nach den Referenzansichten des Golf R (Proportionen,
 * Radstand, Fensterlinie), extrudiert und mit Fenstern, Rädern, Leuchten ergänzt.
 * Kein Zoom per Mausrad, Rendering pausiert, wenn die Startfolie nicht sichtbar ist.
 */
import * as THREE from 'three';
import { OrbitControls } from './OrbitControls.js';
import { RoomEnvironment } from './RoomEnvironment.js';

const box = document.getElementById('g3d');
const canvas = document.getElementById('g3dc');

// Dreiecke der Gruppe 1 (Glas), die nach oben zeigen und im Dachbereich liegen, in Gruppe 0 (Lack) umsortieren
function paintRoof(geo, x0, x1, yMin) {
	const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
	const g1 = geo.groups.find(g => g.materialIndex === 1);
	if (!g1 || geo.index) return;
	const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3();
	const keep = [], move = [];
	for (let t = g1.start; t < g1.start + g1.count; t += 3) {
		A.fromBufferAttribute(pos, t); B.fromBufferAttribute(pos, t + 1); C.fromBufferAttribute(pos, t + 2);
		n.subVectors(C, B).cross(B.clone().sub(A)).normalize();
		const cx = (A.x + B.x + C.x) / 3, cy = (A.y + B.y + C.y) / 3;
		(Math.abs(n.y) > 0.4 && cx > x0 && cx < x1 && cy > yMin ? move : keep).push(t);
	}
	const order = [];
	for (let t = 0; t < g1.start; t += 3) order.push(t);
	move.forEach(t => order.push(t));
	const n0 = order.length * 3;
	keep.forEach(t => order.push(t));
	for (let t = g1.start + g1.count; t < pos.count; t += 3) order.push(t);
	[pos, nor, uv].forEach(att => {
		if (!att) return;
		const src = att.array.slice(), k = att.itemSize;
		order.forEach((t, j) => { for (let v = 0; v < 3; v++) for (let c = 0; c < k; c++) att.array[(j * 3 + v) * k + c] = src[(t + v) * k + c]; });
		att.needsUpdate = true;
	});
	geo.clearGroups();
	geo.addGroup(0, n0, 0);
	geo.addGroup(n0, pos.count - n0, 1);
}

function start() {
	let renderer;
	try {
		renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
	} catch (e) {
		return; // kein WebGL: statisches Foto bleibt sichtbar
	}
	if (!renderer.getContext()) return;
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;

	const scene = new THREE.Scene();
	const pmrem = new THREE.PMREMGenerator(renderer);
	scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

	const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
	camera.position.set(6.6, 2.0, 6.7);

	const controls = new OrbitControls(camera, canvas);
	controls.target.set(0, 0.62, 0);
	controls.enableZoom = false;
	controls.enablePan = false;
	controls.enableDamping = true;
	controls.dampingFactor = 0.08;
	controls.rotateSpeed = 0.7;
	controls.autoRotate = true;
	controls.autoRotateSpeed = 1.6;
	controls.minPolarAngle = 0.95;
	controls.maxPolarAngle = 1.48;
	controls.update();
	// Seite darf auf dem Handy weiter senkrecht scrollen
	canvas.style.touchAction = 'pan-y';

	/* ---------- Licht ---------- */
	scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x0b1424, 0.55));
	const key = new THREE.DirectionalLight(0xffffff, 1.6);
	key.position.set(4, 7, 5);
	scene.add(key);
	const rim = new THREE.DirectionalLight(0x7fc8ff, 1.0);
	rim.position.set(-6, 3, -5);
	scene.add(rim);

	/* ---------- Materialien ---------- */
	const paint = new THREE.MeshPhysicalMaterial({ color: 0xeef1f4, metalness: 0.15, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
	const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0, roughness: 0.18, specularIntensity: 0.12, envMapIntensity: 0.6 });
	const black = new THREE.MeshStandardMaterial({ color: 0x0d0f12, metalness: 0.2, roughness: 0.55 });
	const gloss = new THREE.MeshPhysicalMaterial({ color: 0x08090b, metalness: 0.4, roughness: 0.2, clearcoat: 1 });
	const rubber = new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.9 });
	const alloy = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.9, roughness: 0.28 });
	const caliper = new THREE.MeshStandardMaterial({ color: 0x1f4fd6, metalness: 0.3, roughness: 0.4 });
	const led = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf6ff, emissiveIntensity: 2.2 });
	const ledBlue = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x7fd0ff, emissiveIntensity: 1.6 });
	const tail = new THREE.MeshStandardMaterial({ color: 0x5a0606, emissive: 0xff1a12, emissiveIntensity: 1.4 });
	const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ebf0, metalness: 1, roughness: 0.15 });

	/* ---------- Seitenkontur (Referenz: Golf R, Profilansicht) ---------- */
	// Bildkoordinaten der Referenz (Fahrzeug blickt nach rechts), in Meter umgerechnet
	const S = 0.00378, CX = 660, GY = 447;
	const P = (x, y) => new THREE.Vector2((x - CX) * S, (GY - y) * S);
	const ARCH_R = 103, RW = 290, FW = 1015, WY = 355;

	const body = new THREE.Shape();
	body.moveTo(...P(112, 370).toArray());
	body.lineTo(...P(98, 330).toArray());
	body.lineTo(...P(98, 285).toArray());
	body.quadraticCurveTo(...P(100, 240).toArray(), ...P(122, 205).toArray());
	body.lineTo(...P(150, 150).toArray());
	body.lineTo(...P(310, 155).toArray());
	body.lineTo(...P(905, 176).toArray());
	body.quadraticCurveTo(...P(1060, 190).toArray(), ...P(1150, 222).toArray());
	body.quadraticCurveTo(...P(1205, 238).toArray(), ...P(1216, 268).toArray());
	body.lineTo(...P(1225, 330).toArray());
	body.quadraticCurveTo(...P(1226, 372).toArray(), ...P(1195, 388).toArray());
	body.lineTo(...P(FW + ARCH_R + 6, 388).toArray());
	// vorderer Radlauf
	{
		const c = P(FW, WY);
		body.absarc(c.x, c.y, ARCH_R * S, -0.05, Math.PI + 0.05, false);
	}
	body.lineTo(...P(RW + ARCH_R + 4, 388).toArray());
	{
		const c = P(RW, WY);
		body.absarc(c.x, c.y, ARCH_R * S, -0.05, Math.PI + 0.05, false);
	}
	body.lineTo(...P(150, 382).toArray());
	body.lineTo(...P(112, 370).toArray());

	const bodyW = 1.64, BEV = 0.055;
	const front = P(1224, 0).x, back = P(97, 0).x;
	// Außenkontur abtasten: x-Position der Front (side = 1) bzw. des Hecks (side = -1) in Bildhöhe yPx
	const outline = body.getPoints(48);
	const surfX = (yPx, side) => {
		const y = (GY - yPx) * S;
		let best = side > 0 ? -1e9 : 1e9;
		for (let i = 0; i < outline.length - 1; i++) {
			const a = outline[i], b = outline[i + 1];
			if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) {
				const x = a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x);
				best = side > 0 ? Math.max(best, x) : Math.min(best, x);
			}
		}
		return best + side * BEV;
	};
	// Draufsicht runden (Bug und Heck eingezogen), Fahrgastzelle nach oben verjüngt
	const BELT = P(0, 176).y, TOP = P(0, 40).y;
	const sculpt = (geo, tumble) => {
		const p = geo.attributes.position;
		for (let i = 0; i < p.count; i++) {
			let x = p.getX(i), z = p.getZ(i);
			const y = p.getY(i), az = Math.min(1, Math.abs(z) / 0.9);
			const tf = Math.max(0, Math.min(1, (x - (front - 0.6)) / 0.6));
			const tr = Math.max(0, Math.min(1, ((back + 0.45) - x) / 0.45));
			x -= 0.17 * tf * az ** 4;
			x += 0.08 * tr * az ** 4;
			let f = 1 - 0.1 * tf * tf - 0.05 * tr * tr;
			if (tumble && y > BELT) f -= tumble * Math.min(1, (y - BELT) / (TOP - BELT));
			p.setXYZ(i, x, y, z * f);
		}
		p.needsUpdate = true;
		geo.computeVertexNormals();
		return geo;
	};
	const bodyGeo = new THREE.ExtrudeGeometry(body, { depth: bodyW, bevelEnabled: true, bevelThickness: 0.07, bevelSize: BEV, bevelSegments: 5, curveSegments: 24 });
	bodyGeo.translate(0, 0, -bodyW / 2);
	sculpt(bodyGeo, 0);
	const car = new THREE.Group();
	car.add(new THREE.Mesh(bodyGeo, paint));

	// Fahrgastzelle: Dach und Säulen in Wagenfarbe, Fensterflächen als Aussparungen
	const gh = new THREE.Shape();
	gh.moveTo(...P(150, 152).toArray());
	gh.lineTo(...P(205, 84).toArray());
	gh.quadraticCurveTo(...P(228, 66).toArray(), ...P(268, 62).toArray());
	gh.quadraticCurveTo(...P(470, 44).toArray(), ...P(690, 58).toArray());
	gh.quadraticCurveTo(...P(735, 64).toArray(), ...P(770, 86).toArray());
	gh.lineTo(...P(905, 172).toArray());
	gh.lineTo(...P(310, 157).toArray());
	gh.lineTo(...P(150, 152).toArray());
	const hole = pts => { const h = new THREE.Path(); h.moveTo(...P(...pts[0]).toArray()); pts.slice(1).forEach(p => h.lineTo(...P(...p).toArray())); h.closePath(); return h; };
	gh.holes.push(hole([[600, 76], [700, 72], [742, 84], [868, 162], [600, 160]]));   // vordere Tür
	gh.holes.push(hole([[402, 72], [575, 70], [575, 157], [398, 155]]));               // hintere Tür
	gh.holes.push(hole([[300, 96], [372, 78], [376, 154], [292, 152]]));               // Dreiecksfenster

	const ghW = 1.22;
	const ghGeo = new THREE.ExtrudeGeometry(gh, { depth: ghW, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.045, bevelSegments: 5, curveSegments: 24 });
	ghGeo.translate(0, 0, -ghW / 2);
	sculpt(ghGeo, 0.17);
	// Seitenflächen = Lack, Umlauf = Glas (Front- und Heckscheibe); nach oben zeigende Dachflächen wieder in Lack
	paintRoof(ghGeo, P(258, 0).x, P(700, 0).x, P(0, 100).y);
	car.add(new THREE.Mesh(ghGeo, [paint, glass]));

	// Glaskern hinter den Seitenfenstern
	const core = new THREE.Shape();
	core.moveTo(...P(160, 150).toArray());
	core.lineTo(...P(212, 88).toArray());
	core.quadraticCurveTo(...P(470, 52).toArray(), ...P(760, 92).toArray());
	core.lineTo(...P(895, 170).toArray());
	core.lineTo(...P(160, 150).toArray());
	const coreGeo = new THREE.ExtrudeGeometry(core, { depth: ghW + 0.12, bevelEnabled: false, curveSegments: 16 });
	coreGeo.translate(0, 0, -(ghW + 0.12) / 2);
	sculpt(coreGeo, 0.17);
	car.add(new THREE.Mesh(coreGeo, glass));

	// Dachspoiler (Golf R)
	const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 1.24), gloss);
	spoiler.position.copy(new THREE.Vector3(P(232, 60).x, P(232, 60).y, 0));
	spoiler.rotation.z = 0.12;
	car.add(spoiler);

	/* ---------- Front ---------- */
	const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); car.add(m); return m; };
	const plate = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.7 });
	// schmale LED-Scheinwerfer, dazwischen Grillspange mit Lichtleiste und Logo
	[-1, 1].forEach(s => {
		const x = surfX(266, 1);
		mk(new THREE.BoxGeometry(0.06, 0.07, 0.32), gloss, x - 0.062, P(0, 266).y, s * 0.5, 0, s * -0.2, 0);
		mk(new THREE.BoxGeometry(0.02, 0.018, 0.28), led, x - 0.034, P(0, 261).y, s * 0.5, 0, s * -0.2, 0);
		mk(new THREE.BoxGeometry(0.02, 0.01, 0.16), ledBlue, x - 0.036, P(0, 273).y, s * 0.52, 0, s * -0.2, 0);
	});
	mk(new THREE.BoxGeometry(0.05, 0.065, 0.68), gloss, surfX(268, 1) - 0.016, P(0, 268).y, 0);
	mk(new THREE.BoxGeometry(0.02, 0.008, 0.62), ledBlue, surfX(276, 1) + 0.012, P(0, 276).y, 0);
	// Kennzeichenfeld und große Lufteinlässe (Golf R)
	mk(new THREE.BoxGeometry(0.02, 0.11, 0.52), plate, surfX(312, 1) + 0.006, P(0, 312).y, 0);
	mk(new THREE.BoxGeometry(0.06, 0.1, 0.9), black, surfX(350, 1) - 0.024, P(0, 350).y, 0);
	[-1, 1].forEach(s => mk(new THREE.BoxGeometry(0.06, 0.15, 0.2), black, surfX(338, 1) - 0.08, P(0, 338).y, s * 0.6, 0, s * -0.45, 0));

	// VW-Logo vorne und hinten (Logo-Datei: Wikimedia Commons, gemeinfrei)
	const logoTex = new THREE.TextureLoader().load('assets/img/vwlogo.png');
	logoTex.colorSpace = THREE.SRGBColorSpace;
	const logoMat = new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, metalness: 0.4, roughness: 0.3, emissive: 0xffffff, emissiveMap: logoTex, emissiveIntensity: 0.35 });
	const logoGeo = new THREE.CircleGeometry(0.085, 48);
	mk(logoGeo, logoMat, surfX(268, 1) + 0.012, P(0, 268).y, 0, 0, Math.PI / 2, 0);
	mk(logoGeo, logoMat, surfX(236, -1) - 0.012, P(0, 236).y, 0, 0, -Math.PI / 2, 0);

	/* ---------- Heck ---------- */
	// Rückleuchten auf der schrägen Heckklappe, Neigung aus der Kontur
	const tilt = Math.atan2(surfX(176, -1) - surfX(212, -1), (212 - 176) * S);
	[-1, 1].forEach(s => {
		mk(new THREE.BoxGeometry(0.05, 0.085, 0.4), tail, surfX(194, -1) + 0.018, P(0, 194).y, s * 0.52, 0, s * 0.32, -tilt);
	});
	mk(new THREE.BoxGeometry(0.05, 0.12, 1.2), black, surfX(355, -1) + 0.02, P(0, 355).y, 0);
	// vier Endrohre (Golf R)
	const pipe = new THREE.CylinderGeometry(0.042, 0.042, 0.16, 24);
	[-0.6, -0.47, 0.47, 0.6].forEach(z => mk(pipe, chrome, surfX(362, -1) + 0.03, P(0, 362).y, z, 0, 0, Math.PI / 2));
	// schwarze Seitenschweller
	const sx0 = P(RW + ARCH_R + 10, 0).x, sx1 = P(FW - ARCH_R - 10, 0).x;
	[-1, 1].forEach(s => mk(new THREE.BoxGeometry(sx1 - sx0, 0.065, 0.03), black, (sx0 + sx1) / 2, P(0, 378).y, s * 0.89));

	// Außenspiegel
	[-1, 1].forEach(s => {
		mk(new THREE.BoxGeometry(0.2, 0.11, 0.2), paint, P(855, 0).x, P(0, 168).y, s * 0.97, 0, 0, -0.1);
		mk(new THREE.BoxGeometry(0.05, 0.05, 0.12), gloss, P(880, 0).x, P(0, 178).y, s * 0.88);
	});
	// dunkler Unterboden und Radhäuser
	mk(new THREE.BoxGeometry(3.6, 0.12, 1.5), black, 0, 0.22, 0);

	/* ---------- Räder ---------- */
	const tyreGeo = new THREE.CylinderGeometry(0.345, 0.345, 0.245, 48, 1);
	const rimGeo = new THREE.CylinderGeometry(0.245, 0.245, 0.03, 48);
	const hubGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.035, 24);
	const spokeGeo = new THREE.BoxGeometry(0.2, 0.034, 0.016);
	const discGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 32);
	const wheel = side => {
		const g = new THREE.Group();
		const t = new THREE.Mesh(tyreGeo, rubber); t.rotation.x = Math.PI / 2; g.add(t);
		const face = new THREE.Group(); face.position.z = side * 0.115; g.add(face);
		const disc = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.8, roughness: 0.5 }));
		disc.rotation.x = Math.PI / 2; disc.position.z = -side * 0.05; face.add(disc);
		const cal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.05), caliper); cal.position.set(-0.13, 0.08, -side * 0.025); face.add(cal);
		const ring = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.018, 10, 48), alloy); face.add(ring);
		for (let i = 0; i < 5; i++) {
			const a = i / 5 * Math.PI * 2;
			[-0.09, 0.09].forEach(o => {
				const sp = new THREE.Mesh(spokeGeo, alloy);
				sp.position.set(Math.cos(a + o) * 0.12, Math.sin(a + o) * 0.12, 0);
				sp.rotation.z = a + o;
				face.add(sp);
			});
		}
		const hub = new THREE.Mesh(hubGeo, alloy); hub.rotation.x = Math.PI / 2; face.add(hub);
		return g;
	};
	const wy = P(0, WY).y;
	[[P(RW, 0).x], [P(FW, 0).x]].forEach(([x]) => [-1, 1].forEach(s => { const w = wheel(s); w.position.set(x, wy, s * 0.77); car.add(w); }));

	scene.add(car);

	// weicher Bodenschatten
	const sc = document.createElement('canvas'); sc.width = sc.height = 256;
	const sg = sc.getContext('2d'); const gr = sg.createRadialGradient(128, 128, 10, 128, 128, 128);
	gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
	sg.fillStyle = gr; sg.fillRect(0, 0, 256, 256);
	const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
	shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;
	scene.add(shadow);
	// Bodenkreis mit weichem Rand
	const fc = document.createElement('canvas'); fc.width = fc.height = 256;
	const fg = fc.getContext('2d'); const fgr = fg.createRadialGradient(128, 128, 0, 128, 128, 128);
	fgr.addColorStop(0, 'rgba(90,130,200,.42)'); fgr.addColorStop(0.6, 'rgba(60,100,170,.22)'); fgr.addColorStop(1, 'rgba(40,70,140,0)');
	fg.fillStyle = fgr; fg.fillRect(0, 0, 256, 256);
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), transparent: true, depthWrite: false }));
	floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; floor.renderOrder = -1;
	scene.add(floor);

	/* ---------- Größe, Pixeldichte, Sichtbarkeit ---------- */
	const resize = () => {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		const r = box.getBoundingClientRect();
		const zoom = r.width / (box.offsetWidth || r.width) || 1; // Skalierung der Bühne
		renderer.setPixelRatio(Math.min(2, (window.devicePixelRatio || 1) * zoom));
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	new ResizeObserver(resize).observe(canvas);
	addEventListener('resize', resize);

	let visible = false, raf = 0, last = 0;
	const loop = t => {
		raf = 0;
		if (!visible || document.hidden) return;
		const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
		controls.update(dt);
		renderer.render(scene, camera);
		raf = requestAnimationFrame(loop);
	};
	const run = () => { if (visible && !document.hidden && !raf) { last = 0; resize(); raf = requestAnimationFrame(loop); } };
	new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) run(); }, { threshold: 0.01 }).observe(box);
	document.addEventListener('visibilitychange', run);

	// Nach dem Ziehen gehört die Tastatur wieder der Präsentation
	canvas.addEventListener('pointerup', () => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });

	box.classList.add('ok');
	resize();
	renderer.render(scene, camera);
}

try { start(); } catch (e) { console.warn('3D-Modell nicht verfügbar:', e); }
