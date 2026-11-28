import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const mainJs = fs.readFileSync(path.join(APP_DIR, 'js', 'main.js'), 'utf8');
const municipios = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'data', 'municipios_choco_nsr10.json'), 'utf8'));

function extractTopLevelFunction(source, fnName) {
    const startRegex = new RegExp(`^function\\s+${fnName}\\s*\\(`, 'm');
    const match = startRegex.exec(source);
    assert.ok(match, `No se encontró función de nivel superior: ${fnName}`);
    const rest = source.slice(match.index);
    const endMatch = /\n\}(?=\n|$)/.exec(rest);
    assert.ok(endMatch, `No se encontró cierre de función de nivel superior para: ${fnName}`);
    return rest.slice(0, endMatch.index + 2);
}

const context = vm.createContext({ Math, Number, String, Array, Object, Set, Infinity, parseFloat, isNaN, encodeURIComponent });
const fns = [
    'getFactoresSitioNSR10',
    'calcularEspectroNSR10',
    'calculateGutenbergRichterMLE',
    'classifyLiquefaction',
    'escapeHtml',
    'safeCsvField',
    'distToSegment',
    'haversineDistanceKm',
    'tileToMercatorBbox',
    'lngLatToTilePixel',
    'classifySgcRasterColor',
    'buildInfraSvgDataUrl',
    'getInfraPixelOffset',
    'matchesPotPriorityFilter',
    'resolvePotSelectedIdx',
    'normalizeSearchText',
    'computeApproxMercatorBounds',
    'buildActiveFilterChipsState',
    'extractInspectorData',
    'buildPotConnectivityNotice',
    'buildCompatibleGeoJSON',
    'computeFeatureCollectionBbox',
    'buildChunkedCompatibleGeoJSON',
    'computeTerritorialPriorityIndex',
    'calculateETA',
];
const infraMatch = /const INFRA_COLORS = \{[\s\S]*?\n\};/.exec(mainJs);
assert.ok(infraMatch, 'No se encontró INFRA_COLORS en main.js');
const infraIconsMatch = /const INFRA_ICON_URLS = \{[\s\S]*?\n\};/.exec(mainJs);
assert.ok(infraIconsMatch, 'No se encontró INFRA_ICON_URLS en main.js');
const sgcRampMatch = /const SGC_PGA_COLOR_RAMP = \[[\s\S]*?\n\];/.exec(mainJs);
assert.ok(sgcRampMatch, 'No se encontró SGC_PGA_COLOR_RAMP en main.js');
vm.runInContext(
    `${infraMatch[0].replace(/^const /, 'var ')}\n\n` +
    `${sgcRampMatch[0].replace(/^const /, 'var ')}\n\n` +
    fns.map(name => extractTopLevelFunction(mainJs, name)).join('\n\n') + '\n\n' +
    `${infraIconsMatch[0].replace(/^const /, 'var ')}\n\n`,
    context
);

test('NSR-10 espectro alinea curva Roca Base con períodos del suelo evaluado y alcanza TL', () => {
    for (const suelo of ['D', 'E', 'F']) {
        for (const muniName of ['Quibdó', 'Bahía Solano (Mutis)', 'Pereira', 'Manizales']) {
            const m = municipios.find(x => x.nombre === muniName);
            assert.ok(m, `Municipio requerido no encontrado: ${muniName}`);
            const spec = context.calcularEspectroNSR10(m.aa, m.av, suelo, 1.0);
            const specRoca = context.calcularEspectroNSR10(m.aa, m.av, 'B', 1.0, spec.periods);

            assert.equal(spec.periods.length, specRoca.periods.length);
            assert.deepEqual(Array.from(spec.periods), Array.from(specRoca.periods));
            assert.equal(spec.accelerations.length, specRoca.accelerations.length);
            assert.ok(
                spec.periods[spec.periods.length - 1] >= spec.TL,
                `${m.nombre} suelo ${suelo}: último período ${spec.periods[spec.periods.length - 1]} < TL=${spec.TL}`
            );
        }
    }
});

test('Gutenberg-Richter Aki-Utsu retorna null cuando el filtro supera Mc o rango < 1.0', () => {
    const synthetic = [];
    for (let i = 0; i < 40; i++) {
        synthetic.push({ properties: { magnitud: 2.5 + (i % 25) * 0.1 } });
    }
    const grValid = context.calculateGutenbergRichterMLE(synthetic, 10, 0);
    assert.ok(grValid && Number.isFinite(grValid.b) && grValid.b > 0.5 && grValid.b < 2.0);

    const highFilter = synthetic.filter(f => f.properties.magnitud >= 4.7);
    assert.equal(context.calculateGutenbergRichterMLE(highFilter, 10, 4.7), null);

    const narrowWindow = [];
    for (let i = 0; i < 30; i++) {
        narrowWindow.push({ properties: { magnitud: 3.5 + (i % 6) * 0.1 } });
    }
    assert.equal(context.calculateGutenbergRichterMLE(narrowWindow, 10, 3.5), null);
});

test('Clasificador de licuación diferencia ladera alta, suelos E/F y municipios en Baja', () => {
    const q = municipios.find(m => m.nombre === 'Quibdó');
    const bb = municipios.find(m => m.nombre === 'Bajo Baudó (Pizarro)');
    const ca = municipios.find(m => m.nombre === 'El Carmen de Atrato');
    const sjp = municipios.find(m => m.nombre === 'San José del Palmar');
    const pr = municipios.find(m => m.nombre === 'Pueblo Rico');
    const mi = municipios.find(m => m.nombre === 'Mistrató');

    assert.equal(context.classifyLiquefaction(q.licuacion_riesgo, q.suelo_defecto).pillClass, 'critico');
    assert.equal(context.classifyLiquefaction(bb.licuacion_riesgo, bb.suelo_defecto).pillClass, 'critico');
    assert.equal(context.classifyLiquefaction(ca.licuacion_riesgo, ca.suelo_defecto).uiText, '🟢 Baja (Ladera alta)');
    assert.equal(context.classifyLiquefaction(sjp.licuacion_riesgo, sjp.suelo_defecto).uiText, '🟢 Baja (Ladera alta)');
    assert.equal(context.classifyLiquefaction(pr.licuacion_riesgo, pr.suelo_defecto).uiText, '🟢 Baja (Ladera alta)');
    assert.equal(context.classifyLiquefaction(mi.licuacion_riesgo, mi.suelo_defecto).uiText, '🟢 Baja');
    assert.equal(context.classifyLiquefaction(mi.licuacion_riesgo, mi.suelo_defecto).potText, '🟢 BAJA');
    assert.equal(context.classifyLiquefaction(mi.licuacion_riesgo, 'F').pillClass, 'critico');
});

test('Sanitización XSS (escapeHtml) y anti-fórmula CSV (safeCsvField)', () => {
    assert.equal(
        context.escapeHtml('<img src=x onerror="alert(1)">'),
        '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    );
    assert.equal(context.safeCsvField('=CMD|calc!A0'), "'=CMD|calc!A0");
    assert.equal(context.safeCsvField('+2+3'), "'+2+3");
    assert.equal(context.safeCsvField('@SUM(A1)'), "'@SUM(A1)");
    assert.equal(context.safeCsvField('Quibdó'), 'Quibdó');
});

test('Geometría espacial Haversine y distancia punto-segmento consistentes', () => {
    const quibdo = [ -76.661, 5.695 ];
    const medellin = [ -75.565, 6.244 ];
    const km = context.haversineDistanceKm(quibdo[1], quibdo[0], medellin[1], medellin[0]);
    assert.ok(km > 125 && km < 145, `Distancia esperada ~136 km, obtenida ${km}`);
    const degDist = context.distToSegment(-76.6, 5.7, -76.7, 5.7, -76.5, 5.7);
    assert.ok(Math.abs(degDist) < 1e-9);
});

test('SGC OGC tileToMercatorBbox y 6 colores distintos en convenciones INFRA_COLORS', () => {
    const world = context.tileToMercatorBbox(0, 0, 0);
    assert.ok(Math.abs(world[0] + 20037508.342789244) < 1e-6);
    assert.ok(Math.abs(world[2] - 20037508.342789244) < 1e-6);
    const chocoTile = context.tileToMercatorBbox(73, 124, 8);
    assert.ok(chocoTile[0] < chocoTile[2] && chocoTile[1] < chocoTile[3]);

    const keys = ['vial', 'fluvial', 'maritimo', 'aeropuerto', 'hospital', 'puerto'];
    const hexes = keys.map(k => context.INFRA_COLORS[k]?.hex);
    assert.equal(new Set(hexes).size, 6, 'Cada una de las 6 convenciones debe tener color único');

    const html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
    for (const h of hexes) {
        assert.ok(html.includes(h), `Falta color ${h} en convenciones de index.html`);
    }
});

test('SGC OGC raster hover: lngLatToTilePixel y classifySgcRasterColor interpretan los 15 tonos oficiales', () => {
    const pxQuibdo = context.lngLatToTilePixel(-76.6611, 5.6947, 8);
    assert.equal(pxQuibdo.z, 8);
    assert.ok(Number.isInteger(pxQuibdo.x) && Number.isInteger(pxQuibdo.y));
    assert.ok(pxQuibdo.px >= 0 && pxQuibdo.px <= 255);
    assert.ok(pxQuibdo.py >= 0 && pxQuibdo.py <= 255);

    const low = context.classifySgcRasterColor(26, 150, 65);
    assert.ok(low.pgaEst <= 0.01);
    assert.ok(low.bandLabel.includes('Baja'));

    const mid = context.classifySgcRasterColor(255, 255, 192);
    assert.ok(Math.abs(mid.pgaEst - 0.10) < 0.015);

    const high = context.classifySgcRasterColor(254, 209, 138);
    assert.ok(Math.abs(high.pgaEst - 0.30) < 0.02);
    assert.ok(high.bandLabel.includes('Alta'));

    const veryHigh = context.classifySgcRasterColor(215, 25, 28);
    assert.ok(veryHigh.pgaEst > 0.40);
    assert.ok(veryHigh.bandLabel.includes('Muy Alta'));
});

test('Todos los botones de ayuda (data-info) cuentan con explicación en modalData', () => {
    const html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
    const keys = [...html.matchAll(/data-info="([^"]+)"/g)].map(m => m[1]);
    assert.ok(keys.length >= 24);
    for (const key of keys) {
        const pattern = new RegExp(`'${key}'\\s*:\\s*\``);
        assert.ok(pattern.test(mainJs), `Falta modalData['${key}'] en js/main.js`);
    }
});

test('Puertos DIMAR en vías e infraestructura tienen ícono SVG válido y separación ante hospitales colindantes', () => {
    const infraGeo = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'data', 'vias_infraestructura.geojson'), 'utf8'));
    const pts = infraGeo.features.filter(f => f.geometry.type === 'Point');
    const puertos = pts.filter(f => f.properties.tipo === 'puerto');
    assert.equal(puertos.length, 7);

    for (const tipo of ['puerto', 'hospital', 'aeropuerto']) {
        const url = context.INFRA_ICON_URLS[tipo];
        assert.ok(url && url.startsWith('data:image/svg+xml;charset=utf-8,'));
        assert.ok(!url.includes('#'), `La URL SVG de ${tipo} no debe contener # sin codificar`);
    }

    const acandiPuerto = puertos.find(f => f.properties.id === 'puerto_acandi');
    const acandiHosp = pts.find(f => f.properties.tipo === 'hospital' && f.properties.ciudad === 'Acandí');
    assert.ok(acandiPuerto && acandiHosp);
    const offPuerto = Array.from(context.getInfraPixelOffset(acandiPuerto, pts));
    const offHosp = Array.from(context.getInfraPixelOffset(acandiHosp, pts));
    assert.notDeepEqual(offPuerto, offHosp);
});

test('Filtro Prioridad Chocó (POT) selecciona municipios válidos al excluir Quibdó', () => {
    const indexed = municipios.map((m, idx) => ({ m, idx }));
    const cases = [
        { mode: 'all', expectedCount: 67, expectedFirst: '0', expectedName: 'Quibdó' },
        { mode: 'choco_cat6', expectedCount: 30, expectedFirst: '1', expectedName: 'Bahía Solano (Mutis)' },
        { mode: 'choco_aislados', expectedCount: 22, expectedFirst: '1', expectedName: 'Bahía Solano (Mutis)' },
        { mode: 'choco_costero', expectedCount: 5, expectedFirst: '1', expectedName: 'Bahía Solano (Mutis)' },
        { mode: 'choco_all', expectedCount: 31, expectedFirst: '0', expectedName: 'Quibdó' }
    ];

    for (const c of cases) {
        const matched = indexed.filter(({ m }) => context.matchesPotPriorityFilter(m, c.mode));
        assert.equal(matched.length, c.expectedCount, `Cantidad inesperada para filtro ${c.mode}`);
        const picked = context.resolvePotSelectedIdx(matched, '0', c.mode);
        assert.equal(picked, c.expectedFirst, `Selección inesperada para filtro ${c.mode} partiendo desde idx=0`);
        assert.equal(municipios[Number(picked)].nombre, c.expectedName);
    }
});

test('Al cargar la plataforma todos los controles se restablecen a cero sin restaurar sesión previa', () => {
    assert.match(mainJs, /resetAllControlsToZero\(\{\s*resetCamera:\s*false,\s*skipRender:\s*true\s*\}\);\s*\n\s*window\.addEventListener\('pageshow'/);
    assert.match(mainJs, /function restoreSavedPreferences\(\)\s*\{\s*try\s*\{\s*localStorage\.removeItem\('sismochoco_prefs_v1'\);/);
    assert.doesNotMatch(mainJs, /const raw = localStorage\.getItem\('sismochoco_prefs_v1'\)/);
});

test('Chips de filtros activos, encuadre Mercator, búsqueda acento-agnóstica e inspector fijable', () => {
    assert.equal(context.normalizeSearchText('  Quibdó  '), 'quibdo');
    assert.equal(context.normalizeSearchText('Bahía Solano'), 'bahia solano');

    const bounds = context.computeApproxMercatorBounds({ longitude: -76.66, latitude: 5.69, zoom: 6.5 }, 1200, 800);
    assert.ok(bounds && bounds.minLng < -76.66 && bounds.maxLng > -76.66);
    assert.ok(bounds.minLat < 5.69 && bounds.maxLat > 5.69);

    assert.deepEqual(Array.from(context.buildActiveFilterChipsState({ viewMode: 'none', currentMag: 0, currentTime: 1993, currentMaxDepth: 250 })), []);
    const chips = context.buildActiveFilterChipsState({
        viewMode: 'puntos',
        currentMag: 4.5,
        currentTime: 2010,
        currentMaxDepth: 70,
        highQualityOnly: true,
        viewportFilterEnabled: true,
        showFaults: true,
        showInfra: true
    });
    assert.equal(chips.length, 8);
    assert.ok(chips.some(c => c.key === 'viewport') && chips.some(c => c.key === 'mag'));

    const eqInsp = context.extractInspectorData({
        geometry: { coordinates: [-76.66, 5.69, 0] },
        properties: { id: 'eq1', magnitud: 5.4, profundidad: 22.0, fecha: '2024-03-10T12:00:00Z', municipio: 'Quibdó', gap: 85, rms: 0.4 }
    }, 'sismos-3d');
    assert.equal(eqInsp.title, 'Quibdó');
    assert.equal(eqInsp.compareVal, 5.4);
    assert.equal(eqInsp.metrics.length, 4);

    const faultInsp = context.extractInspectorData({
        geometry: { coordinates: [[-76.7, 6.9], [-76.4, 6.2]] },
        properties: { id: 'falla_murindo', nombre: 'Falla de Murindó', m_max: 7.3, tasa_mm_ano: 3.5, longitud_km: 185, tipo: 'Rumbo' }
    }, 'fallas-core-layer');
    assert.equal(faultInsp.kicker, 'Estructura Tectónica');
    assert.equal(faultInsp.title, 'Falla de Murindó');
    assert.equal(typeof faultInsp.lng, 'number');
    assert.equal(typeof faultInsp.lat, 'number');

    assert.doesNotMatch(mainJs, /if\s*\(\s*!showLiveSGC\s*\)\s*\{\s*if\s*\(\s*viewMode\s*===\s*'puntos'/);
    const simultaneousChips = context.buildActiveFilterChipsState({ viewMode: 'puntos', showLiveSGC: true });
    assert.ok(simultaneousChips.some(c => c.key === 'viewMode') && simultaneousChips.some(c => c.key === 'liveSgc'));

    assert.match(mainJs, /let\s+viewMode\s*=\s*'none'\s*;/);
    assert.match(mainJs, /function\s+resetSpatialVisualization[\s\S]*?viewMode\s*=\s*'none';[\s\S]*?b\.classList\.remove\('active'\)/);
    assert.match(mainJs, /if\s*\(chips\.length\s*===\s*0\s*&&\s*!isEmptyResult\)\s*\{\s*bar\.innerHTML\s*=\s*'';\s*return;\s*\}/);
    assert.doesNotMatch(mainJs, /overview-prompt-pill|Vista base lista/);

    const html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(APP_DIR, 'css', 'styles.css'), 'utf8');
    assert.match(css, /\.profile-tab\[data-profile="nsr10"\]\.active\s*\{\s*background:\s*#047857;/);
    assert.match(css, /\.profile-tab\[data-profile="alcaldia"\]\.active\s*\{\s*background:\s*#B45309;/);
    assert.match(css, /\.info-btn\[data-info="nsr10_info"\],\s*\n\.info-btn\[data-info="espectro_info"\],\s*\n\.info-btn\[data-info="geotecnia_info"\]\s*\{\s*background:\s*#047857\s*!important;/);
    assert.match(css, /\.info-btn\[data-info="pot_info"\],\s*\n\.info-btn\[data-info="infra_info"\]\s*\{\s*background:\s*#B45309\s*!important;/);
    assert.match(css, /#btn-pot-print\s*\{\s*\n\s*background:\s*#B45309\s*!important;/);
    assert.match(mainJs, /espectro_info:\s*'#047857'[\s\S]*?geotecnia_info:\s*'#047857'[\s\S]*?pot_info:\s*'#B45309'[\s\S]*?infra_info:\s*'#B45309'/);
    assert.match(mainJs, /if\s*\(\s*currentProfile\s*===\s*'nsr10'\s*&&\s*selectedNsrMunicipio\s*&&\s*selectedNsrMunicipio\.lat\s*\)/);
    assert.match(mainJs, /'E':\s*\[230,\s*159,\s*0\]/);
    assert.match(mainJs, /id:\s*'pot-municipio-pin'[\s\S]*?getFillColor:\s*\[180,\s*83,\s*9,\s*235\]/);
    assert.match(html, /class="toggle-btn vis-mode-btn"[^>]*id="btn-calor"/);
    assert.ok(html.includes('id="btn-panel-collapse"'));
    assert.ok(html.includes('id="active-filters-bar"'));
    assert.ok(html.includes('id="pinned-inspector"'));
    assert.ok(html.includes('id="check-viewport-filter"'));
    assert.ok(html.includes('id="nsr-municipio-search"') && html.includes('id="pot-municipio-search"'));
});

test('Aviso explícito de conectividad y alcance de evacuación diferencia municipios costeros, aislados y viales', () => {
    const bahia = municipios.find(m => m.nombre === 'Bahía Solano (Mutis)');
    const bojay = municipios.find(m => m.aislamiento_modal && !m.costero_pacifico);
    const quibdo = municipios.find(m => m.nombre === 'Quibdó');

    assert.ok(bahia && bojay && quibdo);

    const nCoastal = context.buildPotConnectivityNotice(bahia);
    assert.equal(nCoastal.level, 'critico');
    assert.match(nCoastal.summary, /tsunami/i);
    assert.match(nCoastal.evacuationDisclaimer, /no cartografía rutas de evacuación/i);
    assert.match(nCoastal.evacuationDisclaimer, /DIMAR/i);

    const nIsolated = context.buildPotConnectivityNotice(bojay);
    assert.equal(nIsolated.level, 'alerta');
    assert.match(nIsolated.summary, /fluvial/i);
    assert.match(nIsolated.evacuationDisclaimer, /no cartografía rutas de evacuación/i);

    const nRoad = context.buildPotConnectivityNotice(quibdo);
    assert.equal(nRoad.level, 'normal');
    assert.match(nRoad.evacuationDisclaimer, /no cartografía rutas de evacuación/i);
});

test('Exportación GeoJSON cumple RFC 7946 2D estricto compatible con QGIS, ArcGIS Earth y Google Earth', () => {
    const sample = [
        {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-78.183, 5.181, -84700.0] },
            properties: { fecha: '1993-06-03', anio: 1993, magnitud: 2.9, profundidad: 84.7, rms: 0.8, gap: 301, municipio: 'BAJO_BAUDO' }
        },
        {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-76.6611, 5.6947, -25000.0] },
            properties: { fecha: '2024-01-19', anio: 2024, magnitud: 5.6, profundidad: 25.0, municipio: 'QUIBDO', fuente: 'SGC' }
        },
        {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [NaN, 5.0] },
            properties: { magnitud: 3.0 }
        }
    ];

    const fc = context.buildCompatibleGeoJSON(sample, 'sismos_choco_1993_2026');
    assert.equal(fc.type, 'FeatureCollection');
    assert.equal(fc.name, 'sismos_choco_1993_2026');
    assert.deepEqual(Object.keys(fc).sort(), ['bbox', 'features', 'name', 'type']);
    assert.equal(fc.features.length, 2);
    assert.deepEqual(Array.from(fc.bbox), [-78.183, 5.181, -76.6611, 5.6947]);

    for (const f of fc.features) {
        assert.equal(f.type, 'Feature');
        assert.equal(typeof f.id, 'number');
        assert.equal(f.geometry.type, 'Point');
        assert.equal(f.geometry.coordinates.length, 2);
        assert.ok(typeof f.properties.name === 'string' && f.properties.name.length > 0);
        assert.ok(typeof f.properties.profundidad_km === 'number');
        assert.ok(typeof f.properties.elevacion_hipocentro_m === 'number');
        assert.ok(typeof f.properties.fuente === 'string' && f.properties.fuente.length > 0);
        for (const v of Object.values(f.properties)) {
            assert.ok(v === null || ['string', 'number', 'boolean'].includes(typeof v));
        }
    }

    // Validación de partición automática a máximo 10,000 componentes por archivo
    const singleChunk = context.buildChunkedCompatibleGeoJSON(sample, 'sismos_choco_1993_2026', 10000);
    assert.equal(singleChunk.length, 1);
    assert.equal(singleChunk[0].filename, 'sismos_choco_1993_2026.geojson');
    assert.equal(singleChunk[0].featureCollection.features.length, 2);

    const syntheticBatch = Array.from({ length: 23500 }, (_, i) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-77.5 + (i % 100) * 0.01, 5.0 + Math.floor(i / 100) * 0.01, -15000] },
        properties: { fecha: '2024-01-01', anio: 2024, magnitud: 3.1, profundidad: 15.0, municipio: 'QUIBDO' }
    }));
    const multiChunks = context.buildChunkedCompatibleGeoJSON(syntheticBatch, 'sismos_choco_1993_2026', 10000);
    assert.equal(multiChunks.length, 3);
    assert.deepEqual(Array.from(multiChunks, c => c.featureCollection.features.length), [10000, 10000, 3500]);
    assert.deepEqual(Array.from(multiChunks, c => c.filename), [
        'sismos_choco_1993_2026_parte_1_de_3.geojson',
        'sismos_choco_1993_2026_parte_2_de_3.geojson',
        'sismos_choco_1993_2026_parte_3_de_3.geojson'
    ]);
    const allIds = new Set();
    for (const ch of multiChunks) {
        assert.ok(ch.featureCollection.features.length <= 10000);
        assert.equal(ch.featureCollection.bbox.length, 4);
        for (const feat of ch.featureCollection.features) {
            assert.equal(feat.geometry.coordinates.length, 2);
            allIds.add(feat.id);
        }
    }
    assert.equal(allIds.size, 23500);
});


test('P-03 / F-DE-02 / F-DE-04: Quibdó Perfil E usa Fv=2.60 (T0=0.25, Tc=1.19, TL=6.24), vértices exactos y bloqueo Perfil F', () => {
    const q = municipios.find(m => m.id === 'quibdo');
    const specE = context.calcularEspectroNSR10(q.aa, q.av, 'E', 1.0);
    assert.equal(specE.Fa, 1.05);
    assert.equal(specE.Fv, 2.60);
    assert.equal(Number(specE.T0.toFixed(2)), 0.25);
    assert.equal(Number(specE.Tc.toFixed(2)), 1.19);
    assert.equal(Number(specE.TL.toFixed(2)), 6.24);
    assert.equal(Number(specE.SaMax.toFixed(2)), 0.92);
    assert.ok(specE.periods.includes(parseFloat(specE.T0.toFixed(3))));
    assert.ok(specE.periods.includes(parseFloat(specE.Tc.toFixed(3))));
    assert.ok(specE.periods.includes(parseFloat(specE.TL.toFixed(3))));

    const specF = context.calcularEspectroNSR10(q.aa, q.av, 'F', 1.0);
    assert.equal(specF.requiresSiteStudy, true);
    assert.match(mainJs, /Exportación bloqueada para Perfil de Suelo F/);
});

test('SG-H02 / GT-01 / P-04 / P-06 / P-07: ETA 3D hipocentral, prioridad multicriterio diferenciada y limpieza HTML', () => {
    const eta2d = context.calculateETA([-76.24, 4.97], [-76.683, 5.161], 3.5, 0);
    const eta3d = context.calculateETA([-76.24, 4.97], [-76.683, 5.161], 3.5, 103);
    assert.ok(parseFloat(eta3d) > parseFloat(eta2d) + 12, `ETA 3D (${eta3d}) debe superar a 2D (${eta2d})`);
    assert.ok(eta3d.includes('hipoc.'));

    // GT-01: El índice multicriterio debe diferenciar los 31 municipios del Chocó (no 31/31 CRÍTICO)
    const chocoMuns = municipios.filter(m => m.departamento === 'Chocó');
    const labels = new Set(chocoMuns.map(m => context.computeTerritorialPriorityIndex(m, 30).label));
    assert.ok(labels.size >= 2, `El índice territorial debe producir múltiples categorías, obtuvo: ${[...labels].join(', ')}`);

    const html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /Zona de influencia \/ retiro \(5 km\)/i);
    assert.doesNotMatch(html, /Conectando a base de datos/i);
    assert.doesNotMatch(html, /gmail\.com|312\s*273\s*0311/i);
    assert.ok(html.includes('SGC2026pqqmro'));
    assert.ok(html.includes('yonathan.galvez3657@ucaldas.edu.co'));
    assert.ok(html.includes('0.25 s') && html.includes('1.19 s') && html.includes('6.24 s'));
});
