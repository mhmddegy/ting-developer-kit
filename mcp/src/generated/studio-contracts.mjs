// Generated from the public Ting Studio contracts. Do not edit manually.
import { createHash } from 'node:crypto';
import { inspectLauncherScene } from './legacy-scene-v2.mjs';

import { visualError, isLauncherState } from './visual-design.mjs';
export const AUTHORING_LABELS = {
  "en": {
    "layout": "Build from parts · Layout and spacing",
    "background": "Build from parts · Backdrop",
    "identity": "Build from parts · Title and crest",
    "navigation": "Build from parts · Navigation",
    "play": "Build from parts · Play button",
    "progress": "Build from parts · Download bar",
    "news": "Build from parts · News",
    "patches": "Build from parts · Patch notes",
    "profiles": "Build from parts · undefined",
    "community": "Build from parts · Community",
    "settings": "Build from parts · Settings",
    "barHeight": "Build from parts · Height",
    "barRadius": "Build from parts · Radius",
    "duration": "Build from parts · Duration",
    "delay": "Build from parts · Delay",
    "transition": "Build from parts · Transition",
    "glowSize": "Build from parts · Glow size",
    "gradientAngle": "Build from parts · Angle",
    "outlineWidth": "Build from parts · Width",
    "shadowX": "Build from parts · Shadow X",
    "shadowY": "Build from parts · Shadow Y",
    "shadowBlur": "Build from parts · Blur",
    "barEffect": "Build from parts · Fill effect",
    "entrance": "Build from parts · Entrance",
    "easing": "Build from parts · Easing",
    "particles": "Build from parts · Particles",
    "hoverAsset": "Build from parts · Hover",
    "pressedAsset": "Build from parts · Pressed",
    "disabledAsset": "Build from parts · Disabled",
    "loadingAsset": "Build from parts · Loading",
    "trackAsset": "Build from parts · Track image",
    "fillAsset": "Build from parts · Fill image",
    "fontAsset": "Build from parts · Project font",
    "showPercent": "Build from parts · Percentage",
    "showSpeed": "Build from parts · Speed",
    "showEta": "Build from parts · Time left",
    "showDetail": "Build from parts · Details",
    "loop": "Build from parts · Loop",
    "trackColor": "Build from parts · Track",
    "fillColor": "Build from parts · Fill",
    "glowColor": "Build from parts · Glow",
    "gradientFrom": "Build from parts · Start",
    "gradientTo": "Build from parts · End",
    "outlineColor": "Build from parts · Outline",
    "shadowColor": "Build from parts · Shadow",
    "font": "Build from parts · Display font",
    "visibleIn": "Build from parts · Show by launcher state",
    "timeline": "Build from parts · Timeline",
    "parts": "Build from parts · Choose a layout, then mix artwork, controls and pages. You can edit every layer in Freeform.",
    "visual": "Build from parts · Launcher styles",
    "style": "Build from parts · Launcher styles",
    "stateScreen": "Build from parts · Show this page during",
    "classNames": "Build from parts · Design · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Build from parts · Launcher artwork",
    "activity": "Build from parts · Status",
    "simulatedHostState": "Build from parts · Preview launcher state",
    "progressPercent": "Build from parts · Percentage",
    "bytesPerSecond": "Build from parts · Speed (B/s)",
    "etaSeconds": "Build from parts · Time left (s)",
    "busy": "Build from parts · Loading",
    "transferOnly": "Build from parts · Only during transfers",
    "hideDuringTransfer": "Build from parts · Hide during transfers",
    "includeLibrary": "Build from parts · Launcher artwork",
    "x": "Build from parts · Keyframe X",
    "y": "Build from parts · Keyframe Y",
    "at": "Build from parts · Time (%)",
    "scale": "Build from parts · Scale",
    "opacity": "Build from parts · Opacity",
    "rotate": "Build from parts · Rotation"
  },
  "de": {
    "layout": "Aus Teilen erstellen · Layout und Abstände",
    "background": "Aus Teilen erstellen · Hintergrund",
    "identity": "Aus Teilen erstellen · Titel und Wappen",
    "navigation": "Aus Teilen erstellen · Navigation",
    "play": "Aus Teilen erstellen · Starttaste",
    "progress": "Aus Teilen erstellen · Downloadleiste",
    "news": "Aus Teilen erstellen · Neuigkeiten",
    "patches": "Aus Teilen erstellen · Patchnotes",
    "profiles": "Aus Teilen erstellen · undefined",
    "community": "Aus Teilen erstellen · Community",
    "settings": "Aus Teilen erstellen · Einstellungen",
    "barHeight": "Aus Teilen erstellen · Höhe",
    "barRadius": "Aus Teilen erstellen · Radius",
    "duration": "Aus Teilen erstellen · Dauer",
    "delay": "Aus Teilen erstellen · Verzögerung",
    "transition": "Aus Teilen erstellen · Übergang",
    "glowSize": "Aus Teilen erstellen · Leuchtradius",
    "gradientAngle": "Aus Teilen erstellen · Winkel",
    "outlineWidth": "Aus Teilen erstellen · Breite",
    "shadowX": "Aus Teilen erstellen · Schatten X",
    "shadowY": "Aus Teilen erstellen · Schatten Y",
    "shadowBlur": "Aus Teilen erstellen · Unschärfe",
    "barEffect": "Aus Teilen erstellen · Fülleffekt",
    "entrance": "Aus Teilen erstellen · Eingang",
    "easing": "Aus Teilen erstellen · Verlauf",
    "particles": "Aus Teilen erstellen · Partikel",
    "hoverAsset": "Aus Teilen erstellen · Maus darüber",
    "pressedAsset": "Aus Teilen erstellen · Gedrückt",
    "disabledAsset": "Aus Teilen erstellen · Deaktiviert",
    "loadingAsset": "Aus Teilen erstellen · Lädt",
    "trackAsset": "Aus Teilen erstellen · Spurbild",
    "fillAsset": "Aus Teilen erstellen · Füllbild",
    "fontAsset": "Aus Teilen erstellen · Projektschrift",
    "showPercent": "Aus Teilen erstellen · Prozent",
    "showSpeed": "Aus Teilen erstellen · Tempo",
    "showEta": "Aus Teilen erstellen · Restzeit",
    "showDetail": "Aus Teilen erstellen · Details",
    "loop": "Aus Teilen erstellen · Wiederholen",
    "trackColor": "Aus Teilen erstellen · Spur",
    "fillColor": "Aus Teilen erstellen · Füllung",
    "glowColor": "Aus Teilen erstellen · Leuchten",
    "gradientFrom": "Aus Teilen erstellen · Start",
    "gradientTo": "Aus Teilen erstellen · Ende",
    "outlineColor": "Aus Teilen erstellen · Kontur",
    "shadowColor": "Aus Teilen erstellen · Schatten",
    "font": "Aus Teilen erstellen · Anzeigeschrift",
    "visibleIn": "Aus Teilen erstellen · Je nach Launcher-Status",
    "timeline": "Aus Teilen erstellen · Zeitleiste",
    "parts": "Aus Teilen erstellen · Wähle ein Layout und kombiniere Grafiken, Steuerelemente und Seiten. In Freiform kannst du jede Ebene bearbeiten.",
    "visual": "Aus Teilen erstellen · Launcher-Stile",
    "style": "Aus Teilen erstellen · Launcher-Stile",
    "stateScreen": "Aus Teilen erstellen · Diese Seite anzeigen bei",
    "classNames": "Aus Teilen erstellen · Design · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Aus Teilen erstellen · Launcher-Grafiken",
    "activity": "Aus Teilen erstellen · Status",
    "simulatedHostState": "Aus Teilen erstellen · Launcher-Status testen",
    "progressPercent": "Aus Teilen erstellen · Prozent",
    "bytesPerSecond": "Aus Teilen erstellen · Tempo (B/s)",
    "etaSeconds": "Aus Teilen erstellen · Restzeit (s)",
    "busy": "Aus Teilen erstellen · Lädt",
    "transferOnly": "Aus Teilen erstellen · Nur bei Übertragungen",
    "hideDuringTransfer": "Aus Teilen erstellen · Bei Übertragungen ausblenden",
    "includeLibrary": "Aus Teilen erstellen · Launcher-Grafiken",
    "x": "Aus Teilen erstellen · Schlüsselbild X",
    "y": "Aus Teilen erstellen · Schlüsselbild Y",
    "at": "Aus Teilen erstellen · Zeit (%)",
    "scale": "Aus Teilen erstellen · Skalierung",
    "opacity": "Aus Teilen erstellen · Deckkraft",
    "rotate": "Aus Teilen erstellen · Drehung"
  },
  "es": {
    "layout": "Crear por partes · Distribución y espaciado",
    "background": "Crear por partes · Fondo",
    "identity": "Crear por partes · Título y emblema",
    "navigation": "Crear por partes · Navegación",
    "play": "Crear por partes · Botón de juego",
    "progress": "Crear por partes · Barra de descarga",
    "news": "Crear por partes · Noticias",
    "patches": "Crear por partes · Notas del parche",
    "profiles": "Crear por partes · undefined",
    "community": "Crear por partes · Comunidad",
    "settings": "Crear por partes · Ajustes",
    "barHeight": "Crear por partes · Altura",
    "barRadius": "Crear por partes · Radio",
    "duration": "Crear por partes · Duración",
    "delay": "Crear por partes · Retraso",
    "transition": "Crear por partes · Transición",
    "glowSize": "Crear por partes · Tamaño del halo",
    "gradientAngle": "Crear por partes · Ángulo",
    "outlineWidth": "Crear por partes · Grosor",
    "shadowX": "Crear por partes · Sombra X",
    "shadowY": "Crear por partes · Sombra Y",
    "shadowBlur": "Crear por partes · Desenfoque",
    "barEffect": "Crear por partes · Efecto de relleno",
    "entrance": "Crear por partes · Entrada",
    "easing": "Crear por partes · Aceleración",
    "particles": "Crear por partes · Partículas",
    "hoverAsset": "Crear por partes · Al pasar el cursor",
    "pressedAsset": "Crear por partes · Pulsado",
    "disabledAsset": "Crear por partes · Desactivado",
    "loadingAsset": "Crear por partes · Cargando",
    "trackAsset": "Crear por partes · Imagen de fondo",
    "fillAsset": "Crear por partes · Imagen de relleno",
    "fontAsset": "Crear por partes · Fuente del proyecto",
    "showPercent": "Crear por partes · Porcentaje",
    "showSpeed": "Crear por partes · Velocidad",
    "showEta": "Crear por partes · Tiempo restante",
    "showDetail": "Crear por partes · Detalles",
    "loop": "Crear por partes · Repetir",
    "trackColor": "Crear por partes · Fondo",
    "fillColor": "Crear por partes · Relleno",
    "glowColor": "Crear por partes · Resplandor",
    "gradientFrom": "Crear por partes · Inicio",
    "gradientTo": "Crear por partes · Fin",
    "outlineColor": "Crear por partes · Contorno",
    "shadowColor": "Crear por partes · Sombra",
    "font": "Crear por partes · Tipografía",
    "visibleIn": "Crear por partes · Mostrar según el estado",
    "timeline": "Crear por partes · Línea de tiempo",
    "parts": "Crear por partes · Elige una distribución y combina imágenes, controles y páginas. Puedes editar cada capa en modo libre.",
    "visual": "Crear por partes · Estilos de lanzador",
    "style": "Crear por partes · Estilos de lanzador",
    "stateScreen": "Crear por partes · Mostrar esta página durante",
    "classNames": "Crear por partes · Diseño · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Crear por partes · Arte del lanzador",
    "activity": "Crear por partes · Estado",
    "simulatedHostState": "Crear por partes · Probar estado del lanzador",
    "progressPercent": "Crear por partes · Porcentaje",
    "bytesPerSecond": "Crear por partes · Velocidad (B/s)",
    "etaSeconds": "Crear por partes · Tiempo restante (s)",
    "busy": "Crear por partes · Cargando",
    "transferOnly": "Crear por partes · Solo durante transferencias",
    "hideDuringTransfer": "Crear por partes · Ocultar al transferir",
    "includeLibrary": "Crear por partes · Arte del lanzador",
    "x": "Crear por partes · Fotograma clave X",
    "y": "Crear por partes · Fotograma clave Y",
    "at": "Crear por partes · Tiempo (%)",
    "scale": "Crear por partes · Escala",
    "opacity": "Crear por partes · Opacidad",
    "rotate": "Crear por partes · Rotación"
  },
  "it": {
    "layout": "Crea per elementi · Layout e spaziatura",
    "background": "Crea per elementi · Sfondo",
    "identity": "Crea per elementi · Titolo e stemma",
    "navigation": "Crea per elementi · Navigazione",
    "play": "Crea per elementi · Pulsante di avvio",
    "progress": "Crea per elementi · Barra di download",
    "news": "Crea per elementi · Novità",
    "patches": "Crea per elementi · Note della patch",
    "profiles": "Crea per elementi · undefined",
    "community": "Crea per elementi · Community",
    "settings": "Crea per elementi · Impostazioni",
    "barHeight": "Crea per elementi · Altezza",
    "barRadius": "Crea per elementi · Raggio",
    "duration": "Crea per elementi · Durata",
    "delay": "Crea per elementi · Ritardo",
    "transition": "Crea per elementi · Transizione",
    "glowSize": "Crea per elementi · Raggio luce",
    "gradientAngle": "Crea per elementi · Angolo",
    "outlineWidth": "Crea per elementi · Spessore",
    "shadowX": "Crea per elementi · Ombra X",
    "shadowY": "Crea per elementi · Ombra Y",
    "shadowBlur": "Crea per elementi · Sfocatura",
    "barEffect": "Crea per elementi · Effetto riempimento",
    "entrance": "Crea per elementi · Ingresso",
    "easing": "Crea per elementi · Curva",
    "particles": "Crea per elementi · Particelle",
    "hoverAsset": "Crea per elementi · Al passaggio",
    "pressedAsset": "Crea per elementi · Premuto",
    "disabledAsset": "Crea per elementi · Disattivato",
    "loadingAsset": "Crea per elementi · Caricamento",
    "trackAsset": "Crea per elementi · Immagine traccia",
    "fillAsset": "Crea per elementi · Immagine riempimento",
    "fontAsset": "Crea per elementi · Font di progetto",
    "showPercent": "Crea per elementi · Percentuale",
    "showSpeed": "Crea per elementi · Velocità",
    "showEta": "Crea per elementi · Tempo residuo",
    "showDetail": "Crea per elementi · Dettagli",
    "loop": "Crea per elementi · Ripeti",
    "trackColor": "Crea per elementi · Traccia",
    "fillColor": "Crea per elementi · Riempimento",
    "glowColor": "Crea per elementi · Bagliore",
    "gradientFrom": "Crea per elementi · Inizio",
    "gradientTo": "Crea per elementi · Fine",
    "outlineColor": "Crea per elementi · Contorno",
    "shadowColor": "Crea per elementi · Ombra",
    "font": "Crea per elementi · Carattere",
    "visibleIn": "Crea per elementi · Mostra per stato",
    "timeline": "Crea per elementi · Sequenza",
    "parts": "Crea per elementi · Scegli un layout e combina immagini, controlli e pagine. Puoi modificare ogni livello in modalità libera.",
    "visual": "Crea per elementi · Stili del launcher",
    "style": "Crea per elementi · Stili del launcher",
    "stateScreen": "Crea per elementi · Mostra questa pagina durante",
    "classNames": "Crea per elementi · Design · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Crea per elementi · Grafica del launcher",
    "activity": "Crea per elementi · Stato",
    "simulatedHostState": "Crea per elementi · Prova stato del launcher",
    "progressPercent": "Crea per elementi · Percentuale",
    "bytesPerSecond": "Crea per elementi · Velocità (B/s)",
    "etaSeconds": "Crea per elementi · Tempo residuo (s)",
    "busy": "Crea per elementi · Caricamento",
    "transferOnly": "Crea per elementi · Solo durante i trasferimenti",
    "hideDuringTransfer": "Crea per elementi · Nascondi durante i trasferimenti",
    "includeLibrary": "Crea per elementi · Grafica del launcher",
    "x": "Crea per elementi · Fotogramma chiave X",
    "y": "Crea per elementi · Fotogramma chiave Y",
    "at": "Crea per elementi · Tempo (%)",
    "scale": "Crea per elementi · Scala",
    "opacity": "Crea per elementi · Opacità",
    "rotate": "Crea per elementi · Rotazione"
  },
  "ar": {
    "layout": "إنشاء من عناصر · التخطيط والتباعد",
    "background": "إنشاء من عناصر · الخلفية",
    "identity": "إنشاء من عناصر · العنوان والشعار",
    "navigation": "إنشاء من عناصر · التنقل",
    "play": "إنشاء من عناصر · زر اللعب",
    "progress": "إنشاء من عناصر · شريط التنزيل",
    "news": "إنشاء من عناصر · الأخبار",
    "patches": "إنشاء من عناصر · ملاحظات التحديث",
    "profiles": "إنشاء من عناصر · undefined",
    "community": "إنشاء من عناصر · المجتمع",
    "settings": "إنشاء من عناصر · الإعدادات",
    "barHeight": "إنشاء من عناصر · الارتفاع",
    "barRadius": "إنشاء من عناصر · نصف القطر",
    "duration": "إنشاء من عناصر · المدة",
    "delay": "إنشاء من عناصر · التأخير",
    "transition": "إنشاء من عناصر · الانتقال",
    "glowSize": "إنشاء من عناصر · حجم التوهج",
    "gradientAngle": "إنشاء من عناصر · الزاوية",
    "outlineWidth": "إنشاء من عناصر · السُمك",
    "shadowX": "إنشاء من عناصر · الظل X",
    "shadowY": "إنشاء من عناصر · الظل Y",
    "shadowBlur": "إنشاء من عناصر · التمويه",
    "barEffect": "إنشاء من عناصر · تأثير التعبئة",
    "entrance": "إنشاء من عناصر · الدخول",
    "easing": "إنشاء من عناصر · التسارع",
    "particles": "إنشاء من عناصر · الجسيمات",
    "hoverAsset": "إنشاء من عناصر · عند المرور",
    "pressedAsset": "إنشاء من عناصر · عند الضغط",
    "disabledAsset": "إنشاء من عناصر · معطّل",
    "loadingAsset": "إنشاء من عناصر · قيد التحميل",
    "trackAsset": "إنشاء من عناصر · صورة المسار",
    "fillAsset": "إنشاء من عناصر · صورة التعبئة",
    "fontAsset": "إنشاء من عناصر · خط المشروع",
    "showPercent": "إنشاء من عناصر · النسبة المئوية",
    "showSpeed": "إنشاء من عناصر · السرعة",
    "showEta": "إنشاء من عناصر · الوقت المتبقي",
    "showDetail": "إنشاء من عناصر · التفاصيل",
    "loop": "إنشاء من عناصر · تكرار",
    "trackColor": "إنشاء من عناصر · المسار",
    "fillColor": "إنشاء من عناصر · التعبئة",
    "glowColor": "إنشاء من عناصر · التوهج",
    "gradientFrom": "إنشاء من عناصر · البداية",
    "gradientTo": "إنشاء من عناصر · النهاية",
    "outlineColor": "إنشاء من عناصر · المحيط",
    "shadowColor": "إنشاء من عناصر · الظل",
    "font": "إنشاء من عناصر · خط العرض",
    "visibleIn": "إنشاء من عناصر · العرض حسب حالة المشغّل",
    "timeline": "إنشاء من عناصر · الخط الزمني",
    "parts": "إنشاء من عناصر · اختر تخطيطًا ثم اجمع الرسومات وعناصر التحكم والصفحات. يمكنك تحرير كل طبقة في الوضع الحر.",
    "visual": "إنشاء من عناصر · أنماط المشغّل",
    "style": "إنشاء من عناصر · أنماط المشغّل",
    "stateScreen": "إنشاء من عناصر · عرض الصفحة أثناء",
    "classNames": "إنشاء من عناصر · التصميم · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "إنشاء من عناصر · صور المشغّل",
    "activity": "إنشاء من عناصر · الحالة",
    "simulatedHostState": "إنشاء من عناصر · معاينة حالة المشغّل",
    "progressPercent": "إنشاء من عناصر · النسبة المئوية",
    "bytesPerSecond": "إنشاء من عناصر · السرعة (B/s)",
    "etaSeconds": "إنشاء من عناصر · الوقت المتبقي (s)",
    "busy": "إنشاء من عناصر · قيد التحميل",
    "transferOnly": "إنشاء من عناصر · أثناء النقل فقط",
    "hideDuringTransfer": "إنشاء من عناصر · إخفاء أثناء النقل",
    "includeLibrary": "إنشاء من عناصر · صور المشغّل",
    "x": "إنشاء من عناصر · إطار رئيسي X",
    "y": "إنشاء من عناصر · إطار رئيسي Y",
    "at": "إنشاء من عناصر · الوقت (%)",
    "scale": "إنشاء من عناصر · المقياس",
    "opacity": "إنشاء من عناصر · التعتيم",
    "rotate": "إنشاء من عناصر · الدوران"
  },
  "zh": {
    "layout": "组合创建 · 布局和间距",
    "background": "组合创建 · 背景",
    "identity": "组合创建 · 标题和徽章",
    "navigation": "组合创建 · 导航",
    "play": "组合创建 · 开始游戏按钮",
    "progress": "组合创建 · 下载进度条",
    "news": "组合创建 · 新闻",
    "patches": "组合创建 · 更新说明",
    "profiles": "组合创建 · undefined",
    "community": "组合创建 · 社区",
    "settings": "组合创建 · 设置",
    "barHeight": "组合创建 · 高度",
    "barRadius": "组合创建 · 圆角",
    "duration": "组合创建 · 持续时间",
    "delay": "组合创建 · 延迟",
    "transition": "组合创建 · 过渡",
    "glowSize": "组合创建 · 光晕大小",
    "gradientAngle": "组合创建 · 角度",
    "outlineWidth": "组合创建 · 宽度",
    "shadowX": "组合创建 · 阴影 X",
    "shadowY": "组合创建 · 阴影 Y",
    "shadowBlur": "组合创建 · 模糊",
    "barEffect": "组合创建 · 填充特效",
    "entrance": "组合创建 · 入场",
    "easing": "组合创建 · 缓动",
    "particles": "组合创建 · 粒子",
    "hoverAsset": "组合创建 · 悬停",
    "pressedAsset": "组合创建 · 按下",
    "disabledAsset": "组合创建 · 禁用",
    "loadingAsset": "组合创建 · 加载中",
    "trackAsset": "组合创建 · 轨道图片",
    "fillAsset": "组合创建 · 填充图片",
    "fontAsset": "组合创建 · 项目字体",
    "showPercent": "组合创建 · 百分比",
    "showSpeed": "组合创建 · 速度",
    "showEta": "组合创建 · 剩余时间",
    "showDetail": "组合创建 · 详情",
    "loop": "组合创建 · 循环",
    "trackColor": "组合创建 · 轨道",
    "fillColor": "组合创建 · 填充",
    "glowColor": "组合创建 · 发光",
    "gradientFrom": "组合创建 · 起始色",
    "gradientTo": "组合创建 · 结束色",
    "outlineColor": "组合创建 · 描边",
    "shadowColor": "组合创建 · 阴影",
    "font": "组合创建 · 显示字体",
    "visibleIn": "组合创建 · 按启动器状态显示",
    "timeline": "组合创建 · 时间轴",
    "parts": "组合创建 · 选择布局，然后自由搭配美术素材、控件和页面。可以在自由模式下编辑每个图层。",
    "visual": "组合创建 · 启动器样式",
    "style": "组合创建 · 启动器样式",
    "stateScreen": "组合创建 · 在此状态显示本页",
    "classNames": "组合创建 · 设计 · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "组合创建 · 启动器美术资源",
    "activity": "组合创建 · 状态",
    "simulatedHostState": "组合创建 · 预览启动器状态",
    "progressPercent": "组合创建 · 百分比",
    "bytesPerSecond": "组合创建 · 速度 (B/s)",
    "etaSeconds": "组合创建 · 剩余时间 (s)",
    "busy": "组合创建 · 加载中",
    "transferOnly": "组合创建 · 仅传输时显示",
    "hideDuringTransfer": "组合创建 · 传输时隐藏",
    "includeLibrary": "组合创建 · 启动器美术资源",
    "x": "组合创建 · 关键帧 X",
    "y": "组合创建 · 关键帧 Y",
    "at": "组合创建 · 时间 (%)",
    "scale": "组合创建 · 缩放",
    "opacity": "组合创建 · 不透明度",
    "rotate": "组合创建 · 旋转"
  },
  "ja": {
    "layout": "パーツから作成 · レイアウトと間隔",
    "background": "パーツから作成 · 背景",
    "identity": "パーツから作成 · タイトルと紋章",
    "navigation": "パーツから作成 · ナビゲーション",
    "play": "パーツから作成 · プレイボタン",
    "progress": "パーツから作成 · ダウンロードバー",
    "news": "パーツから作成 · ニュース",
    "patches": "パーツから作成 · パッチノート",
    "profiles": "パーツから作成 · undefined",
    "community": "パーツから作成 · コミュニティ",
    "settings": "パーツから作成 · 設定",
    "barHeight": "パーツから作成 · 高さ",
    "barRadius": "パーツから作成 · 角丸",
    "duration": "パーツから作成 · 長さ",
    "delay": "パーツから作成 · 遅延",
    "transition": "パーツから作成 · 切り替え",
    "glowSize": "パーツから作成 · 光彩の範囲",
    "gradientAngle": "パーツから作成 · 角度",
    "outlineWidth": "パーツから作成 · 太さ",
    "shadowX": "パーツから作成 · 影 X",
    "shadowY": "パーツから作成 · 影 Y",
    "shadowBlur": "パーツから作成 · ぼかし",
    "barEffect": "パーツから作成 · 塗りの効果",
    "entrance": "パーツから作成 · 登場時",
    "easing": "パーツから作成 · イージング",
    "particles": "パーツから作成 · パーティクル",
    "hoverAsset": "パーツから作成 · ホバー",
    "pressedAsset": "パーツから作成 · 押下中",
    "disabledAsset": "パーツから作成 · 無効",
    "loadingAsset": "パーツから作成 · 読み込み中",
    "trackAsset": "パーツから作成 · 背景画像",
    "fillAsset": "パーツから作成 · 塗り画像",
    "fontAsset": "パーツから作成 · プロジェクトのフォント",
    "showPercent": "パーツから作成 · 進捗率",
    "showSpeed": "パーツから作成 · 速度",
    "showEta": "パーツから作成 · 残り時間",
    "showDetail": "パーツから作成 · 詳細",
    "loop": "パーツから作成 · 繰り返し",
    "trackColor": "パーツから作成 · 背景",
    "fillColor": "パーツから作成 · 塗り",
    "glowColor": "パーツから作成 · 光彩",
    "gradientFrom": "パーツから作成 · 開始色",
    "gradientTo": "パーツから作成 · 終了色",
    "outlineColor": "パーツから作成 · 輪郭",
    "shadowColor": "パーツから作成 · 影",
    "font": "パーツから作成 · 表示フォント",
    "visibleIn": "パーツから作成 · 起動状態に応じた表示",
    "timeline": "パーツから作成 · タイムライン",
    "parts": "パーツから作成 · レイアウトを選んで、画像や操作ボタン、ページを組み合わせます。各レイヤーは自由編集モードで編集できます。",
    "visual": "パーツから作成 · ランチャーのスタイル",
    "style": "パーツから作成 · ランチャーのスタイル",
    "stateScreen": "パーツから作成 · このページを表示する状態",
    "classNames": "パーツから作成 · デザイン · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "パーツから作成 · ランチャー素材",
    "activity": "パーツから作成 · 状態",
    "simulatedHostState": "パーツから作成 · ランチャー状態をプレビュー",
    "progressPercent": "パーツから作成 · 進捗率",
    "bytesPerSecond": "パーツから作成 · 速度 (B/s)",
    "etaSeconds": "パーツから作成 · 残り時間 (s)",
    "busy": "パーツから作成 · 読み込み中",
    "transferOnly": "パーツから作成 · 転送中のみ表示",
    "hideDuringTransfer": "パーツから作成 · 転送中は非表示",
    "includeLibrary": "パーツから作成 · ランチャー素材",
    "x": "パーツから作成 · キーフレーム X",
    "y": "パーツから作成 · キーフレーム Y",
    "at": "パーツから作成 · 時間 (%)",
    "scale": "パーツから作成 · 倍率",
    "opacity": "パーツから作成 · 不透明度",
    "rotate": "パーツから作成 · 回転"
  },
  "ko": {
    "layout": "요소로 만들기 · 레이아웃 및 간격",
    "background": "요소로 만들기 · 배경",
    "identity": "요소로 만들기 · 제목 및 문장",
    "navigation": "요소로 만들기 · 탐색",
    "play": "요소로 만들기 · 플레이 버튼",
    "progress": "요소로 만들기 · 다운로드 바",
    "news": "요소로 만들기 · 소식",
    "patches": "요소로 만들기 · 패치 노트",
    "profiles": "요소로 만들기 · undefined",
    "community": "요소로 만들기 · 커뮤니티",
    "settings": "요소로 만들기 · 설정",
    "barHeight": "요소로 만들기 · 높이",
    "barRadius": "요소로 만들기 · 반경",
    "duration": "요소로 만들기 · 기간",
    "delay": "요소로 만들기 · 지연",
    "transition": "요소로 만들기 · 전환",
    "glowSize": "요소로 만들기 · 광선 크기",
    "gradientAngle": "요소로 만들기 · 각도",
    "outlineWidth": "요소로 만들기 · 두께",
    "shadowX": "요소로 만들기 · 그림자 X",
    "shadowY": "요소로 만들기 · 그림자 Y",
    "shadowBlur": "요소로 만들기 · 흐림",
    "barEffect": "요소로 만들기 · 채우기 효과",
    "entrance": "요소로 만들기 · 등장",
    "easing": "요소로 만들기 · 가속 곡선",
    "particles": "요소로 만들기 · 입자",
    "hoverAsset": "요소로 만들기 · 마우스 오버",
    "pressedAsset": "요소로 만들기 · 누름",
    "disabledAsset": "요소로 만들기 · 비활성화",
    "loadingAsset": "요소로 만들기 · 로딩 중",
    "trackAsset": "요소로 만들기 · 트랙 이미지",
    "fillAsset": "요소로 만들기 · 채우기 이미지",
    "fontAsset": "요소로 만들기 · 프로젝트 글꼴",
    "showPercent": "요소로 만들기 · 백분율",
    "showSpeed": "요소로 만들기 · 속도",
    "showEta": "요소로 만들기 · 남은 시간",
    "showDetail": "요소로 만들기 · 세부 정보",
    "loop": "요소로 만들기 · 반복",
    "trackColor": "요소로 만들기 · 트랙",
    "fillColor": "요소로 만들기 · 채우기",
    "glowColor": "요소로 만들기 · 광선",
    "gradientFrom": "요소로 만들기 · 시작",
    "gradientTo": "요소로 만들기 · 끝",
    "outlineColor": "요소로 만들기 · 윤곽선",
    "shadowColor": "요소로 만들기 · 그림자",
    "font": "요소로 만들기 · 표시 글꼴",
    "visibleIn": "요소로 만들기 · 런처 상태에 따라 표시",
    "timeline": "요소로 만들기 · 타임라인",
    "parts": "요소로 만들기 · 레이아웃을 선택한 후 이미지, 컨트롤, 페이지를 조합하세요. 자유 편집 모드에서 각 레이어를 수정할 수 있습니다.",
    "visual": "요소로 만들기 · 런처 스타일",
    "style": "요소로 만들기 · 런처 스타일",
    "stateScreen": "요소로 만들기 · 이 페이지를 표시할 상태",
    "classNames": "요소로 만들기 · 디자인 · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "요소로 만들기 · 런처 아트",
    "activity": "요소로 만들기 · 상태",
    "simulatedHostState": "요소로 만들기 · 런처 상태 미리 보기",
    "progressPercent": "요소로 만들기 · 백분율",
    "bytesPerSecond": "요소로 만들기 · 속도 (B/s)",
    "etaSeconds": "요소로 만들기 · 남은 시간 (s)",
    "busy": "요소로 만들기 · 로딩 중",
    "transferOnly": "요소로 만들기 · 전송 중에만 표시",
    "hideDuringTransfer": "요소로 만들기 · 전송 중 숨기기",
    "includeLibrary": "요소로 만들기 · 런처 아트",
    "x": "요소로 만들기 · 키프레임 X",
    "y": "요소로 만들기 · 키프레임 Y",
    "at": "요소로 만들기 · 시간 (%)",
    "scale": "요소로 만들기 · 배율",
    "opacity": "요소로 만들기 · 불투명도",
    "rotate": "요소로 만들기 · 회전"
  },
  "fr": {
    "layout": "Assembler des éléments · Disposition et espacement",
    "background": "Assembler des éléments · Arrière-plan",
    "identity": "Assembler des éléments · Titre et emblème",
    "navigation": "Assembler des éléments · Navigation",
    "play": "Assembler des éléments · Bouton de jeu",
    "progress": "Assembler des éléments · Barre de téléchargement",
    "news": "Assembler des éléments · Actualités",
    "patches": "Assembler des éléments · Notes de version",
    "profiles": "Assembler des éléments · undefined",
    "community": "Assembler des éléments · Communauté",
    "settings": "Assembler des éléments · Réglages",
    "barHeight": "Assembler des éléments · Hauteur",
    "barRadius": "Assembler des éléments · Rayon",
    "duration": "Assembler des éléments · Durée",
    "delay": "Assembler des éléments · Délai",
    "transition": "Assembler des éléments · Transition",
    "glowSize": "Assembler des éléments · Taille du halo",
    "gradientAngle": "Assembler des éléments · Angle",
    "outlineWidth": "Assembler des éléments · Épaisseur",
    "shadowX": "Assembler des éléments · Ombre X",
    "shadowY": "Assembler des éléments · Ombre Y",
    "shadowBlur": "Assembler des éléments · Flou",
    "barEffect": "Assembler des éléments · Effet de remplissage",
    "entrance": "Assembler des éléments · Entrée",
    "easing": "Assembler des éléments · Courbe",
    "particles": "Assembler des éléments · Particules",
    "hoverAsset": "Assembler des éléments · Survol",
    "pressedAsset": "Assembler des éléments · Enfoncé",
    "disabledAsset": "Assembler des éléments · Désactivé",
    "loadingAsset": "Assembler des éléments · Chargement",
    "trackAsset": "Assembler des éléments · Image de piste",
    "fillAsset": "Assembler des éléments · Image de remplissage",
    "fontAsset": "Assembler des éléments · Police du projet",
    "showPercent": "Assembler des éléments · Pourcentage",
    "showSpeed": "Assembler des éléments · Débit",
    "showEta": "Assembler des éléments · Temps restant",
    "showDetail": "Assembler des éléments · Détails",
    "loop": "Assembler des éléments · En boucle",
    "trackColor": "Assembler des éléments · Piste",
    "fillColor": "Assembler des éléments · Remplissage",
    "glowColor": "Assembler des éléments · Lueur",
    "gradientFrom": "Assembler des éléments · Début",
    "gradientTo": "Assembler des éléments · Fin",
    "outlineColor": "Assembler des éléments · Contour",
    "shadowColor": "Assembler des éléments · Ombre",
    "font": "Assembler des éléments · Police d’affichage",
    "visibleIn": "Assembler des éléments · Afficher selon l’état",
    "timeline": "Assembler des éléments · Chronologie",
    "parts": "Assembler des éléments · Choisissez une disposition et combinez illustrations, commandes et pages. Chaque calque reste modifiable en mode libre.",
    "visual": "Assembler des éléments · Styles du lanceur",
    "style": "Assembler des éléments · Styles du lanceur",
    "stateScreen": "Assembler des éléments · Afficher cette page pendant",
    "classNames": "Assembler des éléments · Style · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Assembler des éléments · Illustrations du lanceur",
    "activity": "Assembler des éléments · État",
    "simulatedHostState": "Assembler des éléments · Tester un état du lanceur",
    "progressPercent": "Assembler des éléments · Pourcentage",
    "bytesPerSecond": "Assembler des éléments · Débit (B/s)",
    "etaSeconds": "Assembler des éléments · Temps restant (s)",
    "busy": "Assembler des éléments · Chargement",
    "transferOnly": "Assembler des éléments · Pendant le transfert uniquement",
    "hideDuringTransfer": "Assembler des éléments · Masquer pendant le transfert",
    "includeLibrary": "Assembler des éléments · Illustrations du lanceur",
    "x": "Assembler des éléments · Image clé X",
    "y": "Assembler des éléments · Image clé Y",
    "at": "Assembler des éléments · Temps (%)",
    "scale": "Assembler des éléments · Échelle",
    "opacity": "Assembler des éléments · Opacité",
    "rotate": "Assembler des éléments · Rotation"
  },
  "pl": {
    "layout": "Zbuduj z elementów · Układ i odstępy",
    "background": "Zbuduj z elementów · Tło",
    "identity": "Zbuduj z elementów · Tytuł i herb",
    "navigation": "Zbuduj z elementów · Nawigacja",
    "play": "Zbuduj z elementów · Przycisk gry",
    "progress": "Zbuduj z elementów · Pasek pobierania",
    "news": "Zbuduj z elementów · Wieści",
    "patches": "Zbuduj z elementów · Opis aktualizacji",
    "profiles": "Zbuduj z elementów · undefined",
    "community": "Zbuduj z elementów · Społeczność",
    "settings": "Zbuduj z elementów · Ustawienia",
    "barHeight": "Zbuduj z elementów · Wysokość",
    "barRadius": "Zbuduj z elementów · Promień",
    "duration": "Zbuduj z elementów · Czas trwania",
    "delay": "Zbuduj z elementów · Opóźnienie",
    "transition": "Zbuduj z elementów · Przejście",
    "glowSize": "Zbuduj z elementów · Rozmiar poświaty",
    "gradientAngle": "Zbuduj z elementów · Kąt",
    "outlineWidth": "Zbuduj z elementów · Grubość",
    "shadowX": "Zbuduj z elementów · Cień X",
    "shadowY": "Zbuduj z elementów · Cień Y",
    "shadowBlur": "Zbuduj z elementów · Rozmycie",
    "barEffect": "Zbuduj z elementów · Efekt wypełnienia",
    "entrance": "Zbuduj z elementów · Wejście",
    "easing": "Zbuduj z elementów · Przebieg",
    "particles": "Zbuduj z elementów · Cząsteczki",
    "hoverAsset": "Zbuduj z elementów · Po najechaniu",
    "pressedAsset": "Zbuduj z elementów · Wciśnięty",
    "disabledAsset": "Zbuduj z elementów · Wyłączony",
    "loadingAsset": "Zbuduj z elementów · Wczytywanie",
    "trackAsset": "Zbuduj z elementów · Obraz toru",
    "fillAsset": "Zbuduj z elementów · Obraz wypełnienia",
    "fontAsset": "Zbuduj z elementów · Font projektu",
    "showPercent": "Zbuduj z elementów · Procent",
    "showSpeed": "Zbuduj z elementów · Prędkość",
    "showEta": "Zbuduj z elementów · Pozostały czas",
    "showDetail": "Zbuduj z elementów · Szczegóły",
    "loop": "Zbuduj z elementów · Zapętl",
    "trackColor": "Zbuduj z elementów · Tor",
    "fillColor": "Zbuduj z elementów · Wypełnienie",
    "glowColor": "Zbuduj z elementów · Poświata",
    "gradientFrom": "Zbuduj z elementów · Początek",
    "gradientTo": "Zbuduj z elementów · Koniec",
    "outlineColor": "Zbuduj z elementów · Kontur",
    "shadowColor": "Zbuduj z elementów · Cień",
    "font": "Zbuduj z elementów · Krój pisma",
    "visibleIn": "Zbuduj z elementów · Pokaż według stanu",
    "timeline": "Zbuduj z elementów · Oś czasu",
    "parts": "Zbuduj z elementów · Wybierz układ i połącz grafiki, elementy sterujące oraz strony. Każdą warstwę możesz edytować w trybie swobodnym.",
    "visual": "Zbuduj z elementów · Style launchera",
    "style": "Zbuduj z elementów · Style launchera",
    "stateScreen": "Zbuduj z elementów · Pokazuj tę stronę podczas",
    "classNames": "Zbuduj z elementów · Projekt · ting-kit, ting-kit-<design>, ting-kit-<role>",
    "kind": "Zbuduj z elementów · Grafika launchera",
    "activity": "Zbuduj z elementów · Stan",
    "simulatedHostState": "Zbuduj z elementów · Podgląd stanu launchera",
    "progressPercent": "Zbuduj z elementów · Procent",
    "bytesPerSecond": "Zbuduj z elementów · Prędkość (B/s)",
    "etaSeconds": "Zbuduj z elementów · Pozostały czas (s)",
    "busy": "Zbuduj z elementów · Wczytywanie",
    "transferOnly": "Zbuduj z elementów · Tylko podczas przesyłania",
    "hideDuringTransfer": "Zbuduj z elementów · Ukryj podczas przesyłania",
    "includeLibrary": "Zbuduj z elementów · Grafika launchera",
    "x": "Zbuduj z elementów · Klatka kluczowa X",
    "y": "Zbuduj z elementów · Klatka kluczowa Y",
    "at": "Zbuduj z elementów · Czas (%)",
    "scale": "Zbuduj z elementów · Skala",
    "opacity": "Zbuduj z elementów · Krycie",
    "rotate": "Zbuduj z elementów · Obrót"
  }
};
export const STUDIO_SCHEMA_VERSION = "ting.studio-project.v1";
export const STUDIO_SUPPORTED_LOCALES = ["en","de","es","it","ar","zh","ja","ko","fr","pl"];
export const STUDIO_SCOPES = ["project:read","project:write","design:write","css:write","components:write","widgets:read","widgets:write","widgets:publish","assets:write","templates:write","import:run","export:run","preview:read","releases:prepare","releases:activate"];
export const APPROVAL_GATED_ACTIONS = ["design.activate","release.publish","release.promote","release.rollback","widget.publish_public","template.publish_public","project.delete","public_page.enable"];
export const STUDIO_NODE_KINDS = ["container","frame","text","image","button","icon","badge","divider","slot","play-button","progress-bar","patch-notes","status-pill","social-bar","link-button","realm-selector","nav-tabs","component-instance","widget-host"];
export const STUDIO_WIDGET_CAPABILITIES = ["launcher.state.read","launcher.play","launcher.install","launcher.stop","launcher.openUrl","navigation.page","serverStatus.read","storage.widgetState","events.emit","console.log"];
export const STUDIO_PROJECT_V1_JSON_SCHEMA = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://ting.gg/schemas/studio-project.v1.json",
  "title": "Ting Studio Project v1",
  "description": "Canonical JSON document schema for Ting Studio launcher projects unifying Template Studio, Freeform Studio, Code Studio, and AI/MCP operations.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schemaVersion",
    "metadata",
    "tokens",
    "assets",
    "styles",
    "components",
    "widgets",
    "pages",
    "nodes",
    "navigation"
  ],
  "properties": {
    "schemaVersion": {
      "const": "ting.studio-project.v1"
    },
    "metadata": {
      "$ref": "#/$defs/metadata"
    },
    "tokens": {
      "$ref": "#/$defs/tokens"
    },
    "assets": {
      "$ref": "#/$defs/assets"
    },
    "styles": {
      "$ref": "#/$defs/styles"
    },
    "components": {
      "type": "object",
      "maxProperties": 64,
      "propertyNames": {
        "pattern": "^[a-zA-Z0-9_-]{1,64}$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/componentDef"
      }
    },
    "widgets": {
      "type": "object",
      "maxProperties": 24,
      "propertyNames": {
        "pattern": "^[a-zA-Z0-9_-]{1,64}$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/widgetManifestRef"
      }
    },
    "pages": {
      "type": "array",
      "minItems": 1,
      "maxItems": 32,
      "items": {
        "$ref": "#/$defs/page"
      }
    },
    "nodes": {
      "type": "object",
      "maxProperties": 500,
      "propertyNames": {
        "pattern": "^[a-zA-Z0-9_-]{1,64}$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/node"
      }
    },
    "navigation": {
      "$ref": "#/$defs/navigation"
    },
    "templateLink": {
      "$ref": "#/$defs/templateLink"
    }
  },
  "$defs": {
    "locale": {
      "type": "string",
      "enum": [
        "en",
        "de",
        "es",
        "it",
        "ar",
        "zh",
        "ja",
        "ko",
        "fr",
        "pl"
      ]
    },
    "breakpointId": {
      "type": "string",
      "enum": [
        "compact",
        "default",
        "wide"
      ]
    },
    "dimensionValue": {
      "oneOf": [
        {
          "type": "number",
          "minimum": 0,
          "maximum": 7680
        },
        {
          "const": "auto"
        },
        {
          "const": "fill"
        },
        {
          "type": "string",
          "pattern": "^(?:100|[0-9]{1,2}(?:\\.[0-9]+)?)%$"
        }
      ]
    },
    "discordRpc": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "enabled",
        "applicationId",
        "details",
        "state"
      ],
      "properties": {
        "enabled": {
          "type": "boolean"
        },
        "applicationId": {
          "type": "string",
          "maxLength": 20
        },
        "details": {
          "type": "string",
          "maxLength": 128
        },
        "state": {
          "type": "string",
          "maxLength": 128
        },
        "downloadingState": {
          "type": "string",
          "maxLength": 128
        },
        "playingState": {
          "type": "string",
          "maxLength": 128
        },
        "largeImageKey": {
          "type": "string",
          "maxLength": 256
        },
        "largeImageText": {
          "type": "string",
          "maxLength": 128
        },
        "smallImageKey": {
          "type": "string",
          "maxLength": 256
        },
        "smallImageText": {
          "type": "string",
          "maxLength": 128
        },
        "button1Label": {
          "type": "string",
          "maxLength": 32
        },
        "button1Url": {
          "type": "string",
          "maxLength": 512
        },
        "button2Label": {
          "type": "string",
          "maxLength": 32
        },
        "button2Url": {
          "type": "string",
          "maxLength": 512
        },
        "showTimestamp": {
          "type": "boolean"
        }
      }
    },
    "metadata": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name",
        "defaultLocale",
        "translations",
        "discordRpc",
        "socialUrls",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80
        },
        "gameId": {
          "type": "string",
          "pattern": "^[0-9a-fA-F-]{36}$"
        },
        "description": {
          "type": "string",
          "maxLength": 500
        },
        "launcherExeName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 48
        },
        "defaultLocale": {
          "$ref": "#/$defs/locale"
        },
        "translations": {
          "type": "object",
          "propertyNames": {
            "enum": [
              "de",
              "es",
              "it",
              "ar",
              "zh",
              "ja",
              "ko",
              "fr",
              "pl"
            ]
          },
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "news": {
                "type": "string",
                "maxLength": 2000
              },
              "notice": {
                "type": "string",
                "maxLength": 500
              },
              "strings": {
                "type": "object",
                "maxProperties": 200,
                "additionalProperties": {
                  "type": "string",
                  "maxLength": 500
                }
              }
            }
          }
        },
        "discordRpc": {
          "$ref": "#/$defs/discordRpc"
        },
        "socialUrls": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "discord": {
              "type": "string",
              "maxLength": 2048
            },
            "youtube": {
              "type": "string",
              "maxLength": 2048
            },
            "x": {
              "type": "string",
              "maxLength": 2048
            },
            "twitch": {
              "type": "string",
              "maxLength": 2048
            }
          }
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        },
        "legacySource": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "schema",
            "template",
            "editorMode"
          ],
          "properties": {
            "schema": {
              "enum": [
                "studio-design.v1",
                "ting.launcher-scene.v2"
              ]
            },
            "template": {
              "enum": [
                "rpg",
                "mmorpg",
                "fps",
                "minecraft",
                "scifi",
                "cinematic",
                "community",
                "library"
              ]
            },
            "editorMode": {
              "enum": [
                "template",
                "freeform"
              ]
            }
          }
        }
      }
    },
    "typographyScaleStep": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "size",
        "lineHeight",
        "weight"
      ],
      "properties": {
        "size": {
          "type": "number",
          "minimum": 8,
          "maximum": 96
        },
        "lineHeight": {
          "type": "number",
          "minimum": 0.8,
          "maximum": 3
        },
        "weight": {
          "enum": [
            400,
            500,
            600,
            700,
            800,
            900
          ]
        },
        "tracking": {
          "type": "number",
          "minimum": -0.1,
          "maximum": 0.5
        }
      }
    },
    "tokens": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "colors",
        "typography",
        "spacing",
        "radius",
        "borders",
        "shadows",
        "effects",
        "animations",
        "breakpoints"
      ],
      "properties": {
        "colors": {
          "type": "object",
          "maxProperties": 128,
          "additionalProperties": {
            "type": "string",
            "maxLength": 64
          }
        },
        "typography": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "defaultPreset",
            "families",
            "scale"
          ],
          "properties": {
            "defaultPreset": {
              "enum": [
                "system",
                "geist",
                "mono",
                "serif",
                "cinzel",
                "orbitron",
                "rajdhani",
                "pixel"
              ]
            },
            "families": {
              "type": "object",
              "maxProperties": 32,
              "additionalProperties": {
                "type": "string",
                "maxLength": 240
              }
            },
            "scale": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "xs",
                "sm",
                "base",
                "lg",
                "xl",
                "2xl",
                "display"
              ],
              "properties": {
                "xs": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "sm": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "base": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "lg": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "xl": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "2xl": {
                  "$ref": "#/$defs/typographyScaleStep"
                },
                "display": {
                  "$ref": "#/$defs/typographyScaleStep"
                }
              }
            }
          }
        },
        "spacing": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "number",
            "minimum": 0,
            "maximum": 128
          }
        },
        "radius": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "number",
            "minimum": 0,
            "maximum": 64
          }
        },
        "borders": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "width",
              "style",
              "color"
            ],
            "properties": {
              "width": {
                "type": "number",
                "minimum": 0,
                "maximum": 12
              },
              "style": {
                "enum": [
                  "solid",
                  "dashed",
                  "none"
                ]
              },
              "color": {
                "type": "string",
                "maxLength": 64
              }
            }
          }
        },
        "shadows": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "string",
            "maxLength": 240
          }
        },
        "effects": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "glassOpacity",
            "blur",
            "glowIntensity",
            "ambient"
          ],
          "properties": {
            "glassOpacity": {
              "type": "number",
              "minimum": 0,
              "maximum": 100
            },
            "blur": {
              "type": "number",
              "minimum": 0,
              "maximum": 40
            },
            "glowIntensity": {
              "type": "number",
              "minimum": 0,
              "maximum": 48
            },
            "ambient": {
              "enum": [
                "none",
                "scanlines",
                "embers",
                "arcane"
              ]
            },
            "surfaceTint": {
              "type": "string",
              "pattern": "^#[0-9a-fA-F]{6}$"
            }
          }
        },
        "animations": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "preset",
              "durationSec"
            ],
            "properties": {
              "preset": {
                "enum": [
                  "none",
                  "fade-in",
                  "slide-up",
                  "float",
                  "pulse-glow",
                  "shimmer",
                  "custom"
                ]
              },
              "durationSec": {
                "type": "number",
                "minimum": 0.2,
                "maximum": 12
              },
              "easing": {
                "type": "string",
                "maxLength": 64
              },
              "iterationCount": {
                "oneOf": [
                  {
                    "type": "number",
                    "minimum": 1,
                    "maximum": 100
                  },
                  {
                    "const": "infinite"
                  }
                ]
              },
              "keyframeName": {
                "type": "string",
                "pattern": "^[a-zA-Z_-][a-zA-Z0-9_-]{0,48}$"
              }
            }
          }
        },
        "breakpoints": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "compact",
            "default",
            "wide"
          ],
          "properties": {
            "compact": {
              "type": "number",
              "minimum": 320,
              "maximum": 900
            },
            "default": {
              "type": "number",
              "minimum": 320,
              "maximum": 3840
            },
            "wide": {
              "type": "number",
              "minimum": 1000,
              "maximum": 2560
            }
          }
        }
      }
    },
    "assetSource": {
      "oneOf": [
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "assetId",
            "url"
          ],
          "properties": {
            "kind": {
              "const": "cloud"
            },
            "assetId": {
              "type": "string",
              "minLength": 1,
              "maxLength": 64
            },
            "url": {
              "type": "string",
              "minLength": 1,
              "maxLength": 2048
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "blobKey"
          ],
          "properties": {
            "kind": {
              "const": "local-idb"
            },
            "blobKey": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "path"
          ],
          "properties": {
            "kind": {
              "const": "builtin-preset"
            },
            "path": {
              "type": "string",
              "pattern": "^/launchers/[a-zA-Z0-9._-]+\\.(?:png|jpe?g|webp|gif|avif|bmp|ico)$"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "url"
          ],
          "properties": {
            "kind": {
              "const": "external-https"
            },
            "url": {
              "type": "string",
              "minLength": 8,
              "maxLength": 2048
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "dataUri"
          ],
          "properties": {
            "kind": {
              "const": "inline-data"
            },
            "dataUri": {
              "type": "string",
              "maxLength": 131072
            }
          }
        }
      ]
    },
    "assets": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "manifestVersion",
        "items"
      ],
      "properties": {
        "manifestVersion": {
          "const": 1
        },
        "items": {
          "type": "object",
          "maxProperties": 200,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "kind",
              "name",
              "mimeType",
              "bytes",
              "source"
            ],
            "properties": {
              "id": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "kind": {
                "enum": [
                  "image",
                  "icon",
                  "svg",
                  "font"
                ]
              },
              "name": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120
              },
              "mimeType": {
                "type": "string",
                "minLength": 3,
                "maxLength": 120
              },
              "bytes": {
                "type": "integer",
                "minimum": 1,
                "maximum": 4194304
              },
              "sha256": {
                "type": "string",
                "pattern": "^[a-f0-9]{64}$"
              },
              "width": {
                "type": "integer",
                "minimum": 1,
                "maximum": 16384
              },
              "height": {
                "type": "integer",
                "minimum": 1,
                "maximum": 16384
              },
              "source": {
                "$ref": "#/$defs/assetSource"
              }
            }
          }
        }
      }
    },
    "cssDiagnostic": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "code",
        "severity",
        "source",
        "line",
        "column",
        "message"
      ],
      "properties": {
        "code": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64
        },
        "severity": {
          "enum": [
            "error",
            "warning"
          ]
        },
        "source": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128
        },
        "line": {
          "type": "integer",
          "minimum": 0
        },
        "column": {
          "type": "integer",
          "minimum": 0
        },
        "message": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        }
      }
    },
    "styles": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "globalCss",
        "componentCss",
        "nodeCss",
        "compiled"
      ],
      "properties": {
        "globalCss": {
          "type": "string",
          "maxLength": 65536
        },
        "componentCss": {
          "type": "object",
          "maxProperties": 64,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "type": "string",
            "maxLength": 16384
          }
        },
        "nodeCss": {
          "type": "object",
          "maxProperties": 500,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "type": "string",
            "maxLength": 16384
          }
        },
        "compiled": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "compilerVersion",
            "scopeId",
            "cssHash",
            "cssText",
            "diagnostics",
            "compiledAt"
          ],
          "properties": {
            "compilerVersion": {
              "const": "postcss-scope-v1"
            },
            "scopeId": {
              "type": "string",
              "pattern": "^[a-z0-9]{8,16}$"
            },
            "cssHash": {
              "type": "string",
              "maxLength": 64
            },
            "cssText": {
              "type": "string",
              "maxLength": 196608
            },
            "diagnostics": {
              "type": "array",
              "maxItems": 500,
              "items": {
                "$ref": "#/$defs/cssDiagnostic"
              }
            },
            "compiledAt": {
              "type": "string",
              "format": "date-time"
            }
          }
        }
      }
    },
    "componentDef": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name",
        "category",
        "rootNodeId",
        "nodes",
        "propsSchema",
        "variants",
        "slots"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80
        },
        "category": {
          "type": "string",
          "minLength": 1,
          "maxLength": 48
        },
        "rootNodeId": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "nodes": {
          "type": "object",
          "minProperties": 1,
          "maxProperties": 50,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "$ref": "#/$defs/node"
          }
        },
        "propsSchema": {
          "type": "object",
          "maxProperties": 64,
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "type",
              "label"
            ],
            "properties": {
              "type": {
                "enum": [
                  "string",
                  "number",
                  "boolean",
                  "color",
                  "asset",
                  "enum",
                  "pageRef",
                  "url"
                ]
              },
              "label": {
                "type": "string",
                "minLength": 1,
                "maxLength": 64
              },
              "defaultValue": {},
              "options": {
                "type": "array",
                "maxItems": 64,
                "items": {
                  "type": "string",
                  "maxLength": 64
                }
              },
              "min": {
                "type": "number"
              },
              "max": {
                "type": "number"
              }
            }
          }
        },
        "variants": {
          "type": "object",
          "maxProperties": 32,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "name"
            ],
            "properties": {
              "id": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "name": {
                "type": "string",
                "minLength": 1,
                "maxLength": 64
              },
              "propOverrides": {
                "type": "object"
              },
              "styleOverrides": {
                "$ref": "#/$defs/nodeStylePartial"
              }
            }
          }
        },
        "slots": {
          "type": "array",
          "maxItems": 16,
          "items": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          }
        }
      }
    },
    "widgetManifestRef": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "slug",
        "name",
        "version",
        "source",
        "capabilities",
        "configSchema",
        "defaultConfig",
        "sandboxPolicy"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "slug": {
          "type": "string",
          "pattern": "^[a-z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80
        },
        "version": {
          "type": "string",
          "pattern": "^\\d+\\.\\d+\\.\\d+(?:-[a-zA-Z0-9.-]+)?$"
        },
        "source": {
          "enum": [
            "builtin",
            "private",
            "inline-bundle",
            "marketplace"
          ]
        },
        "bundleHash": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "inlineBundle": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "js"
          ],
          "properties": {
            "html": {
              "type": "string"
            },
            "js": {
              "type": "string"
            },
            "css": {
              "type": "string"
            }
          }
        },
        "capabilities": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "enum": [
              "launcher.state.read",
              "launcher.play",
              "launcher.install",
              "launcher.stop",
              "launcher.openUrl",
              "navigation.page",
              "serverStatus.read",
              "storage.widgetState",
              "events.emit",
              "console.log"
            ]
          }
        },
        "configSchema": {
          "type": "object"
        },
        "defaultConfig": {
          "type": "object"
        },
        "sandboxPolicy": {
          "const": "allow-scripts"
        }
      }
    },
    "page": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "slug",
        "label",
        "artboard",
        "rootNodeId"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9_-]{1,32}$",
          "not": {
            "const": "all"
          }
        },
        "slug": {
          "type": "string",
          "pattern": "^[a-z0-9_-]{1,32}$"
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 48
        },
        "isHome": {
          "type": "boolean"
        },
        "artboard": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "width",
            "height",
            "scaling",
            "background"
          ],
          "properties": {
            "width": {
              "type": "integer",
              "minimum": 320,
              "maximum": 3840,
              "default": 960
            },
            "height": {
              "type": "integer",
              "minimum": 240,
              "maximum": 2160,
              "default": 540
            },
            "scaling": {
              "enum": [
                "contain",
                "cover",
                "responsive"
              ]
            },
            "background": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "color",
                "overlayOpacity"
              ],
              "properties": {
                "color": {
                  "type": "string",
                  "maxLength": 64
                },
                "assetId": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "overlayOpacity": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 95
                },
                "gradient": {
                  "type": "string",
                  "maxLength": 240
                }
              }
            }
          }
        },
        "rootNodeId": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "responsiveOverrides": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "compact": {
              "type": "object",
              "additionalProperties": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "layout": {
                    "$ref": "#/$defs/nodeLayoutPartial"
                  },
                  "style": {
                    "$ref": "#/$defs/nodeStylePartial"
                  },
                  "hidden": {
                    "type": "boolean"
                  }
                }
              }
            },
            "wide": {
              "type": "object",
              "additionalProperties": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "layout": {
                    "$ref": "#/$defs/nodeLayoutPartial"
                  },
                  "style": {
                    "$ref": "#/$defs/nodeStylePartial"
                  },
                  "hidden": {
                    "type": "boolean"
                  }
                }
              }
            }
          }
        }
      }
    },
    "nodeLayoutProperties": {
      "type": "object",
      "properties": {
        "mode": {
          "enum": [
            "absolute",
            "flex",
            "grid"
          ]
        },
        "positionType": {
          "enum": [
            "flow",
            "absolute"
          ]
        },
        "x": {
          "type": "number",
          "minimum": -400,
          "maximum": 4240
        },
        "y": {
          "type": "number",
          "minimum": -400,
          "maximum": 2560
        },
        "w": {
          "$ref": "#/$defs/dimensionValue"
        },
        "h": {
          "$ref": "#/$defs/dimensionValue"
        },
        "minW": {
          "type": "number",
          "minimum": 0,
          "maximum": 7680
        },
        "maxW": {
          "type": "number",
          "minimum": 0,
          "maximum": 7680
        },
        "minH": {
          "type": "number",
          "minimum": 0,
          "maximum": 4320
        },
        "maxH": {
          "type": "number",
          "minimum": 0,
          "maximum": 4320
        },
        "zIndex": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000
        },
        "constraints": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "horizontal",
            "vertical"
          ],
          "properties": {
            "horizontal": {
              "enum": [
                "start",
                "end",
                "both",
                "center",
                "scale"
              ]
            },
            "vertical": {
              "enum": [
                "top",
                "bottom",
                "both",
                "center",
                "scale"
              ]
            }
          }
        },
        "flex": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "direction"
          ],
          "properties": {
            "direction": {
              "enum": [
                "row",
                "column"
              ]
            },
            "wrap": {
              "enum": [
                "nowrap",
                "wrap"
              ]
            },
            "justify": {
              "enum": [
                "start",
                "center",
                "end",
                "between",
                "around",
                "evenly"
              ]
            },
            "align": {
              "enum": [
                "start",
                "center",
                "end",
                "stretch",
                "baseline"
              ]
            },
            "gap": {
              "type": "number",
              "minimum": 0,
              "maximum": 128
            },
            "padding": {
              "type": "array",
              "minItems": 4,
              "maxItems": 4,
              "items": {
                "type": "number",
                "minimum": 0,
                "maximum": 128
              }
            },
            "grow": {
              "type": "number",
              "minimum": 0,
              "maximum": 12
            },
            "shrink": {
              "type": "number",
              "minimum": 0,
              "maximum": 12
            },
            "alignSelf": {
              "enum": [
                "auto",
                "start",
                "center",
                "end",
                "stretch"
              ]
            }
          }
        },
        "grid": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "columns"
          ],
          "properties": {
            "columns": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200
            },
            "rows": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200
            },
            "colGap": {
              "type": "number",
              "minimum": 0,
              "maximum": 128
            },
            "rowGap": {
              "type": "number",
              "minimum": 0,
              "maximum": 128
            },
            "padding": {
              "type": "array",
              "minItems": 4,
              "maxItems": 4,
              "items": {
                "type": "number",
                "minimum": 0,
                "maximum": 128
              }
            },
            "colSpan": {
              "type": "integer",
              "minimum": 1,
              "maximum": 12
            },
            "rowSpan": {
              "type": "integer",
              "minimum": 1,
              "maximum": 12
            }
          }
        },
        "overflow": {
          "enum": [
            "hidden",
            "visible",
            "auto",
            "clip"
          ]
        }
      }
    },
    "nodeLayout": {
      "allOf": [
        {
          "$ref": "#/$defs/nodeLayoutProperties"
        }
      ],
      "additionalProperties": false,
      "required": [
        "mode",
        "w",
        "h",
        "zIndex"
      ]
    },
    "nodeLayoutPartial": {
      "allOf": [
        {
          "$ref": "#/$defs/nodeLayoutProperties"
        }
      ],
      "additionalProperties": false
    },
    "nodeStyleProperties": {
      "type": "object",
      "properties": {
        "bg": {
          "type": "string",
          "maxLength": 64
        },
        "textColor": {
          "type": "string",
          "maxLength": 64
        },
        "borderColor": {
          "type": "string",
          "maxLength": 64
        },
        "borderWidth": {
          "type": "number",
          "minimum": 0,
          "maximum": 12
        },
        "accentColor": {
          "type": "string",
          "maxLength": 64
        },
        "radius": {
          "type": "number",
          "minimum": 0,
          "maximum": 64
        },
        "blur": {
          "type": "number",
          "minimum": 0,
          "maximum": 40
        },
        "glow": {
          "type": "number",
          "minimum": 0,
          "maximum": 48
        },
        "shadow": {
          "type": "string",
          "maxLength": 240
        },
        "opacity": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "rotation": {
          "type": "number",
          "minimum": -360,
          "maximum": 360
        },
        "fontPreset": {
          "enum": [
            "system",
            "geist",
            "mono",
            "serif",
            "cinzel",
            "orbitron",
            "rajdhani",
            "pixel"
          ]
        },
        "fontSize": {
          "type": "number",
          "minimum": 8,
          "maximum": 96
        },
        "fontWeight": {
          "enum": [
            "normal",
            "semibold",
            "bold",
            "black"
          ]
        },
        "lineHeight": {
          "type": "number",
          "minimum": 0.8,
          "maximum": 3
        },
        "letterSpacing": {
          "type": "number",
          "minimum": -0.1,
          "maximum": 0.5
        },
        "align": {
          "enum": [
            "left",
            "center",
            "right"
          ]
        },
        "animation": {
          "enum": [
            "none",
            "fade-in",
            "slide-up",
            "float",
            "pulse-glow",
            "shimmer"
          ]
        },
        "animationDuration": {
          "type": "number",
          "minimum": 0.2,
          "maximum": 12
        },
        "classNames": {
          "type": "array",
          "maxItems": 16,
          "items": {
            "type": "string",
            "pattern": "^[a-zA-Z_-][a-zA-Z0-9_-]{0,48}$"
          }
        },
        "tokenBindings": {
          "type": "object",
          "maxProperties": 32,
          "additionalProperties": {
            "type": "string",
            "maxLength": 96
          }
        }
      }
    },
    "nodeStyle": {
      "allOf": [
        {
          "$ref": "#/$defs/nodeStyleProperties"
        }
      ],
      "additionalProperties": false,
      "required": [
        "opacity"
      ]
    },
    "nodeStylePartial": {
      "allOf": [
        {
          "$ref": "#/$defs/nodeStyleProperties"
        }
      ],
      "additionalProperties": false
    },
    "visibilityCondition": {
      "oneOf": [
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind"
          ],
          "properties": {
            "kind": {
              "const": "always"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "equals"
          ],
          "properties": {
            "kind": {
              "const": "hostBusy"
            },
            "equals": {
              "type": "boolean"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "equals"
          ],
          "properties": {
            "kind": {
              "const": "serverOnline"
            },
            "equals": {
              "type": "boolean"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "locales"
          ],
          "properties": {
            "kind": {
              "const": "localeIn"
            },
            "locales": {
              "type": "array",
              "minItems": 1,
              "items": {
                "$ref": "#/$defs/locale"
              }
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "platforms"
          ],
          "properties": {
            "kind": {
              "const": "platformIn"
            },
            "platforms": {
              "type": "array",
              "minItems": 1,
              "items": {
                "enum": [
                  "windows-x64",
                  "linux-x64",
                  "macos-arm64",
                  "macos-x64"
                ]
              }
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "key",
            "value"
          ],
          "properties": {
            "kind": {
              "const": "stateEquals"
            },
            "key": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "value": {
              "type": [
                "string",
                "number",
                "boolean"
              ]
            }
          }
        }
      ]
    },
    "action": {
      "oneOf": [
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "play"
            },
            "launchArgs": {
              "type": "string",
              "maxLength": 256
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "install"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "stop"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "pageId"
          ],
          "properties": {
            "type": {
              "const": "navigatePage"
            },
            "pageId": {
              "type": "string",
              "pattern": "^[a-z0-9_-]{1,32}$"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "url"
          ],
          "properties": {
            "type": {
              "const": "openUrl"
            },
            "url": {
              "type": "string",
              "minLength": 8,
              "maxLength": 2048
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "key",
            "value"
          ],
          "properties": {
            "type": {
              "const": "setState"
            },
            "key": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "value": {
              "type": [
                "string",
                "number",
                "boolean"
              ]
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "toggleSettings"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "chooseFolder"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "locale"
          ],
          "properties": {
            "type": {
              "const": "setLocale"
            },
            "locale": {
              "$ref": "#/$defs/locale"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type"
          ],
          "properties": {
            "type": {
              "const": "selfUpdate"
            }
          }
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "widgetNodeId",
            "event"
          ],
          "properties": {
            "type": {
              "const": "emitWidgetEvent"
            },
            "widgetNodeId": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "event": {
              "type": "string",
              "minLength": 1,
              "maxLength": 64
            },
            "payload": {
              "type": "object"
            }
          }
        }
      ]
    },
    "interaction": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "trigger",
        "action"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "trigger": {
          "enum": [
            "click",
            "hover",
            "focus",
            "mount",
            "stateChange"
          ]
        },
        "condition": {
          "$ref": "#/$defs/visibilityCondition"
        },
        "action": {
          "$ref": "#/$defs/action"
        }
      }
    },
    "node": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "kind",
        "name",
        "parentId",
        "children",
        "pageScope",
        "layout",
        "style",
        "props",
        "interactions",
        "visibility"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "kind": {
          "enum": [
            "container",
            "frame",
            "text",
            "image",
            "button",
            "icon",
            "badge",
            "divider",
            "slot",
            "play-button",
            "progress-bar",
            "patch-notes",
            "status-pill",
            "social-bar",
            "link-button",
            "realm-selector",
            "nav-tabs",
            "component-instance",
            "widget-host"
          ]
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64
        },
        "parentId": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            }
          ]
        },
        "children": {
          "type": "array",
          "maxItems": 500,
          "items": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          }
        },
        "pageScope": {
          "type": "string",
          "pattern": "^[a-z0-9_-]{1,32}$"
        },
        "groupId": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "layout": {
          "$ref": "#/$defs/nodeLayout"
        },
        "style": {
          "$ref": "#/$defs/nodeStyle"
        },
        "props": {
          "type": "object",
          "properties": {
            "visual": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "barHeight": {
                  "type": "number",
                  "minimum": 2,
                  "maximum": 60
                },
                "barRadius": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 40
                },
                "duration": {
                  "type": "number",
                  "minimum": 100,
                  "maximum": 10000
                },
                "delay": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 10000
                },
                "transition": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 3000
                },
                "glowSize": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 48
                },
                "gradientAngle": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 360
                },
                "outlineWidth": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 8
                },
                "shadowX": {
                  "type": "number",
                  "minimum": -50,
                  "maximum": 50
                },
                "shadowY": {
                  "type": "number",
                  "minimum": -50,
                  "maximum": 50
                },
                "shadowBlur": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 50
                },
                "barEffect": {
                  "type": "string",
                  "enum": [
                    "none",
                    "shine",
                    "stripes",
                    "pulse"
                  ]
                },
                "entrance": {
                  "type": "string",
                  "enum": [
                    "none",
                    "fade",
                    "rise",
                    "slide",
                    "zoom"
                  ]
                },
                "easing": {
                  "type": "string",
                  "enum": [
                    "linear",
                    "ease",
                    "ease-in",
                    "ease-out",
                    "ease-in-out"
                  ]
                },
                "particles": {
                  "type": "string",
                  "enum": [
                    "none",
                    "snow",
                    "embers",
                    "stars"
                  ]
                },
                "hoverAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "pressedAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "disabledAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "loadingAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "trackAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "fillAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "fontAsset": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                },
                "showPercent": {
                  "type": "boolean"
                },
                "showSpeed": {
                  "type": "boolean"
                },
                "showEta": {
                  "type": "boolean"
                },
                "showDetail": {
                  "type": "boolean"
                },
                "loop": {
                  "type": "boolean"
                },
                "trackColor": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "fillColor": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "glowColor": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "gradientFrom": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "gradientTo": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "outlineColor": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "shadowColor": {
                  "type": "string",
                  "pattern": "^#[0-9a-fA-F]{6}$"
                },
                "font": {
                  "type": "string",
                  "pattern": "^[\\p{L}\\p{M}\\p{N} -]{1,48}$"
                },
                "visibleIn": {
                  "type": "array",
                  "uniqueItems": true,
                  "maxItems": 8,
                  "items": {
                    "type": "string",
                    "enum": [
                      "installing",
                      "updating",
                      "repairing",
                      "ready",
                      "maintenance",
                      "error",
                      "uninstalled",
                      "running"
                    ]
                  }
                },
                "timeline": {
                  "type": "array",
                  "maxItems": 8,
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "properties": {
                      "at": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 100
                      },
                      "x": {
                        "type": "number",
                        "minimum": -960,
                        "maximum": 960
                      },
                      "y": {
                        "type": "number",
                        "minimum": -960,
                        "maximum": 960
                      },
                      "scale": {
                        "type": "number",
                        "minimum": 0.1,
                        "maximum": 4
                      },
                      "opacity": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      },
                      "rotate": {
                        "type": "number",
                        "minimum": -360,
                        "maximum": 360
                      }
                    },
                    "required": [
                      "at",
                      "x",
                      "y",
                      "scale",
                      "opacity",
                      "rotate"
                    ]
                  }
                }
              }
            },
            "stateScreen": {
              "type": "string",
              "enum": [
                "installing",
                "updating",
                "repairing",
                "ready",
                "maintenance",
                "error",
                "uninstalled",
                "running"
              ]
            },
            "transferOnly": {
              "type": "boolean"
            },
            "hideDuringTransfer": {
              "type": "boolean"
            }
          }
        },
        "instance": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "componentId",
            "propOverrides"
          ],
          "properties": {
            "componentId": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "variantId": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "propOverrides": {
              "type": "object"
            },
            "slotOverrides": {
              "type": "object",
              "additionalProperties": {
                "type": "array",
                "items": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9_-]{1,64}$"
                }
              }
            },
            "nodeOverrides": {
              "type": "object",
              "additionalProperties": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "style": {
                    "$ref": "#/$defs/nodeStylePartial"
                  },
                  "props": {
                    "type": "object"
                  },
                  "visibility": {
                    "type": "object",
                    "additionalProperties": false,
                    "properties": {
                      "hidden": {
                        "type": "boolean"
                      },
                      "locked": {
                        "type": "boolean"
                      },
                      "condition": {
                        "$ref": "#/$defs/visibilityCondition"
                      }
                    }
                  }
                }
              }
            }
          }
        },
        "widget": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "widgetId",
            "config"
          ],
          "properties": {
            "widgetId": {
              "type": "string",
              "pattern": "^[a-zA-Z0-9_-]{1,64}$"
            },
            "config": {
              "type": "object"
            }
          }
        },
        "interactions": {
          "type": "array",
          "maxItems": 24,
          "items": {
            "$ref": "#/$defs/interaction"
          }
        },
        "visibility": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "hidden",
            "locked"
          ],
          "properties": {
            "hidden": {
              "type": "boolean"
            },
            "locked": {
              "type": "boolean"
            },
            "condition": {
              "$ref": "#/$defs/visibilityCondition"
            }
          }
        }
      }
    },
    "navItem": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "label",
        "target"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 60
        },
        "icon": {
          "enum": [
            "none",
            "play",
            "rocket",
            "sword",
            "shield",
            "sparkles",
            "flame",
            "globe",
            "discord",
            "youtube",
            "twitch",
            "download",
            "settings",
            "crown",
            "cpu",
            "gamepad"
          ]
        },
        "customIconAssetId": {
          "type": "string",
          "pattern": "^[a-zA-Z0-9_-]{1,64}$"
        },
        "target": {
          "oneOf": [
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "pageId"
              ],
              "properties": {
                "kind": {
                  "const": "page"
                },
                "pageId": {
                  "type": "string",
                  "pattern": "^[a-z0-9_-]{1,32}$"
                }
              }
            },
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "url"
              ],
              "properties": {
                "kind": {
                  "const": "https"
                },
                "url": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 2048
                }
              }
            },
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "action"
              ],
              "properties": {
                "kind": {
                  "const": "action"
                },
                "action": {
                  "$ref": "#/$defs/action"
                }
              }
            }
          ]
        },
        "activeWhen": {
          "oneOf": [
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "pageId"
              ],
              "properties": {
                "kind": {
                  "const": "page"
                },
                "pageId": {
                  "type": "string",
                  "pattern": "^[a-z0-9_-]{1,32}$"
                }
              }
            },
            {
              "$ref": "#/$defs/visibilityCondition"
            }
          ]
        },
        "visibleWhen": {
          "$ref": "#/$defs/visibilityCondition"
        },
        "children": {
          "type": "array",
          "maxItems": 24,
          "items": {
            "$ref": "#/$defs/navItem"
          }
        }
      }
    },
    "navigation": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "menus"
      ],
      "properties": {
        "menus": {
          "type": "object",
          "maxProperties": 32,
          "propertyNames": {
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          },
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "name",
              "orientation",
              "items"
            ],
            "properties": {
              "id": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "name": {
                "type": "string",
                "minLength": 1,
                "maxLength": 64
              },
              "orientation": {
                "enum": [
                  "horizontal",
                  "vertical"
                ]
              },
              "style": {
                "enum": [
                  "tabs",
                  "sidebar",
                  "rail",
                  "pills",
                  "dropdown"
                ]
              },
              "items": {
                "type": "array",
                "maxItems": 32,
                "items": {
                  "$ref": "#/$defs/navItem"
                }
              }
            }
          }
        }
      }
    },
    "templateLink": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "templateId",
        "layoutStructure",
        "layoutMode",
        "activeLens",
        "detachedNodeIds",
        "lastSyncedHash",
        "params"
      ],
      "properties": {
        "templateId": {
          "enum": [
            "rpg",
            "mmorpg",
            "fps",
            "minecraft",
            "scifi",
            "cinematic",
            "community",
            "library"
          ]
        },
        "layoutStructure": {
          "enum": [
            "rpg",
            "mmorpg",
            "fps",
            "minecraft",
            "scifi"
          ]
        },
        "layoutMode": {
          "enum": [
            "cinematic",
            "community",
            "library"
          ]
        },
        "activeLens": {
          "enum": [
            "template",
            "freeform",
            "code"
          ]
        },
        "detachedNodeIds": {
          "type": "array",
          "maxItems": 500,
          "items": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9_-]{1,64}$"
          }
        },
        "lastSyncedHash": {
          "type": "string",
          "maxLength": 64
        },
        "params": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "playPosition",
            "playSize",
            "playLabel",
            "socialPosition",
            "socialSize",
            "socialStyle",
            "updatesPosition",
            "widgetOrder",
            "enabledWidgets",
            "socials",
            "fontStyle",
            "titleScale",
            "padding"
          ],
          "properties": {
            "playPosition": {
              "enum": [
                "left",
                "center",
                "right"
              ]
            },
            "playSize": {
              "enum": [
                "sm",
                "md",
                "lg",
                "xl"
              ]
            },
            "playLabel": {
              "type": "string",
              "maxLength": 32
            },
            "socialPosition": {
              "enum": [
                "top",
                "bottom",
                "sidebar",
                "floating"
              ]
            },
            "socialSize": {
              "enum": [
                "sm",
                "md",
                "lg"
              ]
            },
            "socialStyle": {
              "enum": [
                "icons",
                "labels",
                "pills"
              ]
            },
            "updatesPosition": {
              "enum": [
                "left",
                "right",
                "bottom",
                "hidden"
              ]
            },
            "widgetOrder": {
              "type": "array",
              "minItems": 3,
              "maxItems": 3,
              "uniqueItems": true,
              "items": {
                "enum": [
                  "status",
                  "patchNotes",
                  "socials"
                ]
              }
            },
            "enabledWidgets": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "status",
                "patchNotes",
                "socials"
              ],
              "properties": {
                "status": {
                  "type": "boolean"
                },
                "patchNotes": {
                  "type": "boolean"
                },
                "socials": {
                  "type": "boolean"
                }
              }
            },
            "socials": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "discord",
                "youtube",
                "x",
                "twitch"
              ],
              "properties": {
                "discord": {
                  "type": "boolean"
                },
                "youtube": {
                  "type": "boolean"
                },
                "x": {
                  "type": "boolean"
                },
                "twitch": {
                  "type": "boolean"
                }
              }
            },
            "fontStyle": {
              "enum": [
                "sans",
                "mono",
                "serif",
                "display"
              ]
            },
            "titleScale": {
              "type": "number",
              "minimum": 0.75,
              "maximum": 1.45
            },
            "padding": {
              "type": "number",
              "minimum": 10,
              "maximum": 40
            }
          }
        }
      }
    }
  }
};
export const STUDIO_CAPABILITIES_SPEC = {
  "server": "@ting-gg/mcp",
  "version": "2.0.0",
  "schemaVersion": "ting.studio-project.v1",
  "locales": [
    "en",
    "de",
    "es",
    "it",
    "ar",
    "zh",
    "ja",
    "ko",
    "fr",
    "pl"
  ],
  "platforms": [
    "windows-x64",
    "linux-x64"
  ],
  "scopes": [
    "project:read",
    "project:write",
    "design:write",
    "css:write",
    "components:write",
    "widgets:read",
    "widgets:write",
    "widgets:publish",
    "assets:write",
    "templates:write",
    "import:run",
    "export:run",
    "preview:read",
    "releases:prepare",
    "releases:activate"
  ],
  "approvalGatedActions": [
    "design.activate",
    "release.publish",
    "release.promote",
    "release.rollback",
    "widget.publish_public",
    "template.publish_public",
    "project.delete",
    "public_page.enable"
  ],
  "entitlements": {
    "freeTingStudio": [
      "up to 50 active draft projects per workspace",
      "Template, Freeform, and Code Studio editors",
      "immutable revision history & restore",
      "private reusable components & templates",
      "private sandboxed custom widgets (<= 128 KiB)",
      "local browser IndexedDB blobs & private draft cloud assets (50 MiB / 25 files)",
      "interactive preview & .tingstudio/.tingdesign import/export",
      "scoped ting_stu_ API & MCP drafting"
    ],
    "paidProduction": [
      "live launcher design activation",
      "production build uploads & publishing",
      "public play page & Global Edge CDN player delivery",
      "paid production asset CDN & team seats"
    ]
  },
  "limits": {
    "defaultArtboard": {
      "width": 960,
      "height": 540
    },
    "maxNodes": 500,
    "maxPages": 32,
    "maxNestingDepth": 12,
    "maxComponents": 64,
    "maxComponentNodes": 50,
    "maxComponentRecursionDepth": 8,
    "maxWidgets": 24,
    "maxWidgetBundleBytes": 131072,
    "maxAssets": 200,
    "maxAssetBytes": 4194304,
    "maxInlineDataUriBytes": 131072,
    "maxGlobalCssBytes": 65536,
    "maxScopedCssBytes": 16384,
    "maxProjectJsonBytes": 4194304,
    "maxNavDepth": 3,
    "maxOpsPerBatch": 100
  },
  "httpLimits": {
    "maxMcpRequestBytes": 4194304,
    "maxMcpResponseBytes": 65536
  },
  "createProjectResponseIdField": "id",
  "visualAuthoring": {
    "start": {
      "tool": "ting_studio_create_project",
      "templateId": "blank"
    },
    "recipes": "ting://components/catalog",
    "uploads": {
      "tool": "ting_studio_import_package",
      "format": "asset",
      "confirm": true,
      "scope": "assets:write",
      "maxBase64Length": 4100000
    },
    "preview": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "activity": {
          "type": "string",
          "enum": [
            "installing",
            "updating",
            "repairing",
            "ready",
            "maintenance",
            "error",
            "uninstalled",
            "running"
          ]
        },
        "busy": {
          "type": "boolean"
        },
        "progressPercent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "bytesPerSecond": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000000
        },
        "etaSeconds": {
          "type": "number",
          "minimum": 0,
          "maximum": 31536000
        }
      }
    }
  },
  "supportedOperationTypes": {
    "core": [
      "addNode",
      "updateNode",
      "moveNode",
      "resizeNode",
      "reparentNode",
      "reorderChildren",
      "deleteNode",
      "duplicateNodes",
      "setNodeStyle",
      "setNodeProps",
      "setNodeLayout",
      "setNodeInteractions",
      "setNodeVisibility",
      "setToken",
      "upsertAsset",
      "deleteAsset",
      "setGlobalCss",
      "setComponentCss",
      "setNodeCss",
      "upsertComponent",
      "deleteComponent",
      "instantiateComponent",
      "detachInstance",
      "upsertWidget",
      "deleteWidget",
      "upsertPage",
      "deletePage",
      "setResponsiveOverride",
      "upsertNavMenu",
      "deleteNavMenu",
      "updateMetadata",
      "applyTemplatePreset",
      "buildFromParts",
      "setActiveLens"
    ],
    "aliases": [
      "node.create",
      "node.update",
      "node.move",
      "node.reparent",
      "node.delete",
      "node.duplicate",
      "node.group",
      "node.ungroup",
      "page.create",
      "page.update",
      "page.delete",
      "page.reorder",
      "token.set",
      "token.delete",
      "style.setGlobalCss",
      "style.setNodeCss",
      "style.setComponentCss",
      "component.create",
      "component.update",
      "component.instantiate",
      "component.detach",
      "widget.attach",
      "widget.configure",
      "navigation.update",
      "interaction.set",
      "localization.set",
      "theme.convertTemplateToFreeform",
      "metadata.update"
    ]
  }
};
export const COMPONENTS_CATALOG = {
  "schemaVersion": "ting.studio-project.v1",
  "nodeKinds": [
    "container",
    "frame",
    "text",
    "image",
    "button",
    "icon",
    "badge",
    "divider",
    "slot",
    "play-button",
    "progress-bar",
    "patch-notes",
    "status-pill",
    "social-bar",
    "link-button",
    "realm-selector",
    "nav-tabs",
    "component-instance",
    "widget-host"
  ],
  "containerNodeKinds": [
    "container",
    "frame",
    "slot"
  ],
  "launcherDesign": {
    "instructions": "Start with templateId blank. Submit a buildFromParts operation once on the empty draft. Select, mix or omit groups. Edit the resulting nodes and pages with normal design operations.",
    "recipes": {
      "rpg": {
        "type": "buildFromParts",
        "parts": {
          "layout": "rpg",
          "background": "rpg",
          "identity": "rpg",
          "navigation": "rpg",
          "play": "rpg",
          "progress": "rpg",
          "news": "rpg",
          "patches": "rpg",
          "profiles": "rpg",
          "community": "rpg",
          "settings": "rpg"
        }
      },
      "mmorpg": {
        "type": "buildFromParts",
        "parts": {
          "layout": "mmorpg",
          "background": "mmorpg",
          "identity": "mmorpg",
          "navigation": "mmorpg",
          "play": "mmorpg",
          "progress": "mmorpg",
          "news": "mmorpg",
          "patches": "mmorpg",
          "profiles": "mmorpg",
          "community": "mmorpg",
          "settings": "mmorpg"
        }
      },
      "fps": {
        "type": "buildFromParts",
        "parts": {
          "layout": "fps",
          "background": "fps",
          "identity": "fps",
          "navigation": "fps",
          "play": "fps",
          "progress": "fps",
          "news": "fps",
          "patches": "fps",
          "profiles": "fps",
          "community": "fps",
          "settings": "fps"
        }
      },
      "minecraft": {
        "type": "buildFromParts",
        "parts": {
          "layout": "minecraft",
          "background": "minecraft",
          "identity": "minecraft",
          "navigation": "minecraft",
          "play": "minecraft",
          "progress": "minecraft",
          "news": "minecraft",
          "patches": "minecraft",
          "profiles": "minecraft",
          "community": "minecraft",
          "settings": "minecraft"
        }
      },
      "scifi": {
        "type": "buildFromParts",
        "parts": {
          "layout": "scifi",
          "background": "scifi",
          "identity": "scifi",
          "navigation": "scifi",
          "play": "scifi",
          "progress": "scifi",
          "news": "scifi",
          "patches": "scifi",
          "profiles": "scifi",
          "community": "scifi",
          "settings": "scifi"
        }
      }
    },
    "artwork": [
      {
        "id": "art-rpg-background",
        "kind": "image",
        "name": "Valiant Shield · Background",
        "mimeType": "image/webp",
        "bytes": 71116,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/valiant-shield-preview.webp"
        }
      },
      {
        "id": "art-rpg-crest",
        "kind": "image",
        "name": "Valiant Shield · Crest",
        "mimeType": "image/webp",
        "bytes": 14368,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-rpg-crest.webp"
        }
      },
      {
        "id": "art-rpg-play",
        "kind": "image",
        "name": "Valiant Shield · Play button",
        "mimeType": "image/webp",
        "bytes": 36664,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-rpg-play.webp"
        }
      },
      {
        "id": "art-rpg-banner",
        "kind": "image",
        "name": "Valiant Shield · Banner",
        "mimeType": "image/webp",
        "bytes": 108770,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-rpg-banner.webp"
        }
      },
      {
        "id": "art-mmorpg-background",
        "kind": "image",
        "name": "Eldoria · Background",
        "mimeType": "image/webp",
        "bytes": 108410,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/eldoria-preview.webp"
        }
      },
      {
        "id": "art-mmorpg-crest",
        "kind": "image",
        "name": "Eldoria · Crest",
        "mimeType": "image/webp",
        "bytes": 24760,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-mmorpg-crest.webp"
        }
      },
      {
        "id": "art-mmorpg-play",
        "kind": "image",
        "name": "Eldoria · Play button",
        "mimeType": "image/webp",
        "bytes": 86996,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-mmorpg-play.webp"
        }
      },
      {
        "id": "art-fps-background",
        "kind": "image",
        "name": "Strike Vector · Background",
        "mimeType": "image/webp",
        "bytes": 94558,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/strike-vector-preview.webp"
        }
      },
      {
        "id": "art-fps-crest",
        "kind": "image",
        "name": "Strike Vector · Crest",
        "mimeType": "image/webp",
        "bytes": 1066,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-fps-crest.webp"
        }
      },
      {
        "id": "art-fps-play",
        "kind": "image",
        "name": "Strike Vector · Play button",
        "mimeType": "image/webp",
        "bytes": 64440,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-fps-play.webp"
        }
      },
      {
        "id": "art-minecraft-background",
        "kind": "image",
        "name": "CraftRealm · Background",
        "mimeType": "image/webp",
        "bytes": 90040,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/craft-realm-preview.webp"
        }
      },
      {
        "id": "art-minecraft-crest",
        "kind": "image",
        "name": "CraftRealm · Crest",
        "mimeType": "image/webp",
        "bytes": 2806,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-minecraft-crest.webp"
        }
      },
      {
        "id": "art-minecraft-play",
        "kind": "image",
        "name": "CraftRealm · Play button",
        "mimeType": "image/webp",
        "bytes": 13268,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-minecraft-play.webp"
        }
      },
      {
        "id": "art-scifi-background",
        "kind": "image",
        "name": "Aether's Edge · Background",
        "mimeType": "image/webp",
        "bytes": 120046,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/aethers-edge-preview.webp"
        }
      },
      {
        "id": "art-scifi-crest",
        "kind": "image",
        "name": "Aether's Edge · Crest",
        "mimeType": "image/webp",
        "bytes": 3732,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-scifi-crest.webp"
        }
      },
      {
        "id": "art-scifi-play",
        "kind": "image",
        "name": "Aether's Edge · Play button",
        "mimeType": "image/webp",
        "bytes": 124756,
        "source": {
          "kind": "builtin-preset",
          "path": "/launchers/kit-scifi-play.webp"
        }
      }
    ],
    "operations": [
      {
        "type": "upsertAsset",
        "asset": {
          "id": "art-mmorpg-play",
          "kind": "image",
          "name": "Eldoria · Play button",
          "mimeType": "image/webp",
          "bytes": 86996,
          "source": {
            "kind": "builtin-preset",
            "path": "/launchers/kit-mmorpg-play.webp"
          }
        }
      },
      {
        "type": "setNodeStyle",
        "nodeId": "tpl-play",
        "style": {
          "classNames": [
            "ting-kit",
            "ting-kit-mmorpg",
            "ting-kit-launch"
          ]
        }
      },
      {
        "type": "setNodeProps",
        "nodeId": "tpl-play",
        "props": {
          "visual": {
            "hoverAsset": "art-mmorpg-play",
            "transition": 180
          }
        }
      },
      {
        "type": "setNodeProps",
        "nodeId": "tpl-progress",
        "props": {
          "visual": {
            "barEffect": "shine",
            "showPercent": true,
            "showSpeed": true,
            "showEta": true
          }
        }
      },
      {
        "type": "setNodeProps",
        "nodeId": "starter-home",
        "props": {
          "stateScreen": "ready"
        }
      }
    ],
    "fields": {
      "parts": {
        "type": "object",
        "minProperties": 1,
        "additionalProperties": false,
        "description": "buildFromParts on a blank project. Choose each group independently. Omit groups to leave them out.",
        "properties": {
          "layout": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "background": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "identity": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "navigation": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "play": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "progress": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "news": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "patches": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "profiles": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "community": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          },
          "settings": {
            "type": "string",
            "enum": [
              "rpg",
              "mmorpg",
              "fps",
              "minecraft",
              "scifi"
            ]
          }
        }
      },
      "style": {
        "type": "object",
        "properties": {
          "classNames": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "setNodeStyle uses ting-kit, ting-kit-<design> and ting-kit-<role>. Roles include home, inner, nav, crest, dock, banner, insignia, brand, story, choice, version, launch, status, transfer, release, thumb, history, title, kicker, illustration, row, date, rowname, action, copy, profiles, socials."
          }
        }
      },
      "props": {
        "type": "object",
        "description": "setNodeProps merges at the top level. Include the complete visual object when changing effects.",
        "properties": {
          "assetId": {
            "type": "string"
          },
          "visual": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "barHeight": {
                "type": "number",
                "minimum": 2,
                "maximum": 60
              },
              "barRadius": {
                "type": "number",
                "minimum": 0,
                "maximum": 40
              },
              "duration": {
                "type": "number",
                "minimum": 100,
                "maximum": 10000
              },
              "delay": {
                "type": "number",
                "minimum": 0,
                "maximum": 10000
              },
              "transition": {
                "type": "number",
                "minimum": 0,
                "maximum": 3000
              },
              "glowSize": {
                "type": "number",
                "minimum": 0,
                "maximum": 48
              },
              "gradientAngle": {
                "type": "number",
                "minimum": 0,
                "maximum": 360
              },
              "outlineWidth": {
                "type": "number",
                "minimum": 0,
                "maximum": 8
              },
              "shadowX": {
                "type": "number",
                "minimum": -50,
                "maximum": 50
              },
              "shadowY": {
                "type": "number",
                "minimum": -50,
                "maximum": 50
              },
              "shadowBlur": {
                "type": "number",
                "minimum": 0,
                "maximum": 50
              },
              "barEffect": {
                "type": "string",
                "enum": [
                  "none",
                  "shine",
                  "stripes",
                  "pulse"
                ]
              },
              "entrance": {
                "type": "string",
                "enum": [
                  "none",
                  "fade",
                  "rise",
                  "slide",
                  "zoom"
                ]
              },
              "easing": {
                "type": "string",
                "enum": [
                  "linear",
                  "ease",
                  "ease-in",
                  "ease-out",
                  "ease-in-out"
                ]
              },
              "particles": {
                "type": "string",
                "enum": [
                  "none",
                  "snow",
                  "embers",
                  "stars"
                ]
              },
              "hoverAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "pressedAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "disabledAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "loadingAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "trackAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "fillAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "fontAsset": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9_-]{1,64}$"
              },
              "showPercent": {
                "type": "boolean"
              },
              "showSpeed": {
                "type": "boolean"
              },
              "showEta": {
                "type": "boolean"
              },
              "showDetail": {
                "type": "boolean"
              },
              "loop": {
                "type": "boolean"
              },
              "trackColor": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "fillColor": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "glowColor": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "gradientFrom": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "gradientTo": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "outlineColor": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "shadowColor": {
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "font": {
                "type": "string",
                "pattern": "^[\\p{L}\\p{M}\\p{N} -]{1,48}$"
              },
              "visibleIn": {
                "type": "array",
                "uniqueItems": true,
                "maxItems": 8,
                "items": {
                  "type": "string",
                  "enum": [
                    "installing",
                    "updating",
                    "repairing",
                    "ready",
                    "maintenance",
                    "error",
                    "uninstalled",
                    "running"
                  ]
                }
              },
              "timeline": {
                "type": "array",
                "maxItems": 8,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "properties": {
                    "at": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 100
                    },
                    "x": {
                      "type": "number",
                      "minimum": -960,
                      "maximum": 960
                    },
                    "y": {
                      "type": "number",
                      "minimum": -960,
                      "maximum": 960
                    },
                    "scale": {
                      "type": "number",
                      "minimum": 0.1,
                      "maximum": 4
                    },
                    "opacity": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    },
                    "rotate": {
                      "type": "number",
                      "minimum": -360,
                      "maximum": 360
                    }
                  },
                  "required": [
                    "at",
                    "x",
                    "y",
                    "scale",
                    "opacity",
                    "rotate"
                  ]
                }
              }
            }
          },
          "stateScreen": {
            "type": "string",
            "enum": [
              "installing",
              "updating",
              "repairing",
              "ready",
              "maintenance",
              "error",
              "uninstalled",
              "running"
            ],
            "description": "Assign one page root to each state."
          },
          "transferOnly": {
            "type": "boolean"
          },
          "hideDuringTransfer": {
            "type": "boolean"
          }
        }
      }
    }
  },
  "starterComponents": [
    {
      "id": "hero-lockup",
      "name": "Hero Lockup",
      "category": "Branding",
      "rootNodeId": "hero-root",
      "nodeCount": 5,
      "propsSchema": {
        "seasonTag": {
          "type": "string",
          "label": "Season Badge",
          "defaultValue": "SEASON 1 LIVE"
        },
        "title": {
          "type": "string",
          "label": "Headline",
          "defaultValue": "CHRONICLES OF AETHER"
        },
        "tagline": {
          "type": "string",
          "label": "Subtitle",
          "defaultValue": "Enter the shattered citadel and claim your relic."
        }
      },
      "variants": [
        "primary",
        "ghost"
      ],
      "slots": [
        "extra"
      ]
    },
    {
      "id": "action-dock",
      "name": "Action Dock",
      "category": "Launcher Controls",
      "rootNodeId": "dock-root",
      "nodeCount": 4,
      "propsSchema": {
        "ctaLabel": {
          "type": "string",
          "label": "Play Button Text",
          "defaultValue": "PLAY NOW"
        }
      },
      "variants": [
        "primary",
        "compact"
      ],
      "slots": [
        "actions"
      ]
    },
    {
      "id": "glass-patch-card",
      "name": "Glass Patch Card",
      "category": "Updates & News",
      "rootNodeId": "patch-card-root",
      "nodeCount": 4,
      "propsSchema": {
        "badgeText": {
          "type": "string",
          "label": "Release Tag",
          "defaultValue": "PATCH NOTES"
        },
        "headline": {
          "type": "string",
          "label": "Headline",
          "defaultValue": "Latest Build Highlights"
        }
      },
      "variants": [
        "primary",
        "secondary"
      ],
      "slots": [
        "footer"
      ]
    },
    {
      "id": "status-pill-kit",
      "name": "Status Pill",
      "category": "Telemetry",
      "rootNodeId": "status-kit-root",
      "nodeCount": 2,
      "propsSchema": {
        "statusLabel": {
          "type": "string",
          "label": "Status Label",
          "defaultValue": "Realm Online"
        }
      },
      "variants": [
        "primary",
        "ghost"
      ],
      "slots": []
    },
    {
      "id": "navigation-rail",
      "name": "Navigation Rail",
      "category": "Navigation",
      "rootNodeId": "rail-root",
      "nodeCount": 4,
      "propsSchema": {
        "brandText": {
          "type": "string",
          "label": "Brand Title",
          "defaultValue": "STUDIO"
        }
      },
      "variants": [
        "primary",
        "secondary"
      ],
      "slots": []
    },
    {
      "id": "realm-card",
      "name": "Realm Card",
      "category": "Launcher Controls",
      "rootNodeId": "realm-card-root",
      "nodeCount": 4,
      "propsSchema": {
        "heading": {
          "type": "string",
          "label": "Card Heading",
          "defaultValue": "TARGET REALM"
        },
        "pickerLabel": {
          "type": "string",
          "label": "Selector Label",
          "defaultValue": "Region"
        }
      },
      "variants": [
        "primary",
        "compact"
      ],
      "slots": [
        "meta"
      ]
    }
  ]
};
export const WIDGET_SDK_V1_SPEC = {
  "schemaVersion": "ting.widget.v1",
  "protocol": "ting.widget-rpc.v1",
  "lifecycle": [
    "bootstrapping",
    "initializing",
    "mounted",
    "unmounting",
    "faulted"
  ],
  "hostToWidgetMessages": [
    "init",
    "mount",
    "update",
    "unmount",
    "rpc:response"
  ],
  "widgetToHostMessages": [
    "ready",
    "rpc:request",
    "widget:event",
    "widget:console"
  ],
  "capabilities": [
    "launcher.state.read",
    "launcher.play",
    "launcher.install",
    "launcher.stop",
    "launcher.openUrl",
    "navigation.page",
    "serverStatus.read",
    "storage.widgetState",
    "events.emit",
    "console.log"
  ],
  "limits": {
    "maxBundleBytes": 131072,
    "maxRpcBytes": 65536,
    "maxRpcDepth": 6,
    "maxMessagesPerSec": 30,
    "burstLimit": 10,
    "readyTimeoutMs": 2000,
    "unmountGraceMs": 200,
    "kvMaxBytes": 16384
  },
  "manifestSchema": {
    "required": [
      "schemaVersion",
      "id",
      "slug",
      "name",
      "version",
      "sandboxPolicy",
      "capabilities",
      "defaultSize",
      "configSchema",
      "files"
    ],
    "fields": {
      "schemaVersion": "Must be \"ting.widget.v1\".",
      "id": "Matches /^[a-z0-9_-]{1,64}$/.",
      "slug": "Matches /^[a-z0-9-]{2,48}$/.",
      "name": "1..60 characters.",
      "version": "Valid SemVer string (e.g. \"1.0.0\").",
      "sandboxPolicy": "Immutable; must be strictly \"allow-scripts\".",
      "capabilities": "Array of allowed widget capability strings.",
      "defaultSize": {
        "required": true,
        "shape": "{ w: number (40..1920), h: number (32..1080), minW?: number, minH?: number, maxW?: number, maxH?: number }"
      },
      "configSchema": {
        "required": true,
        "format": "flat-field-map",
        "note": "Flat map of config keys to field descriptors — NOT JSON Schema { type: \"object\", properties: { ... } }.",
        "fieldShape": "{ type: 'string' | 'number' | 'boolean' | 'color' | 'enum', label: string (1..60), default?: unknown, options?: string[], min?: number, max?: number }",
        "maxKeys": 32
      },
      "files": {
        "required": true,
        "shape": "{ js: string (safe relative path, required), css?: string, html?: string }"
      }
    }
  },
  "exampleManifest": {
    "schemaVersion": "ting.widget.v1",
    "id": "server-status-badge",
    "slug": "server-status-badge",
    "name": "Server Status Badge",
    "version": "1.0.0",
    "sandboxPolicy": "allow-scripts",
    "capabilities": [
      "launcher.state.read"
    ],
    "defaultSize": {
      "w": 280,
      "h": 120,
      "minW": 160,
      "minH": 80
    },
    "configSchema": {
      "title": {
        "type": "string",
        "label": "Title",
        "default": "Realm Status"
      },
      "showCount": {
        "type": "boolean",
        "label": "Show Players",
        "default": true
      },
      "accentColor": {
        "type": "color",
        "label": "Accent Color",
        "default": "#2DD4BF"
      }
    },
    "files": {
      "js": "widget.js",
      "css": "widget.css",
      "html": "index.html"
    }
  },
  "upsertBehavior": "PATCH /api/v1/studio/widgets/{widgetId} updates an existing widget by UUID or slug. In ting_studio_upsert_widget, passing a non-UUID slug that returns 404 falls back cleanly to idempotent POST /api/v1/studio/widgets (ON CONFLICT (workspace_id, slug) DO UPDATE), while a missing UUID fails closed with 404."
};
export const WIDGET_SECURITY_V1_SPEC = {
  "schemaVersion": "ting.widget.v1",
  "iframeAttributes": {
    "sandbox": "allow-scripts",
    "referrerPolicy": "no-referrer",
    "allow": ""
  },
  "forbiddenSandboxTokens": [
    "allow-same-origin",
    "allow-top-navigation",
    "allow-top-navigation-by-user-activation",
    "allow-forms",
    "allow-popups",
    "allow-modals",
    "allow-pointer-lock"
  ],
  "srcdocCsp": "default-src 'none'; script-src 'nonce-<ephemeral>'; style-src 'nonce-<ephemeral>' 'unsafe-inline'; img-src https: data: blob:; font-src data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';",
  "capabilities": [
    "launcher.state.read",
    "launcher.play",
    "launcher.install",
    "launcher.stop",
    "launcher.openUrl",
    "navigation.page",
    "serverStatus.read",
    "storage.widgetState",
    "events.emit",
    "console.log"
  ],
  "unconditionallyDeniedActions": [
    "chooseFolder",
    "toggleSettings",
    "selfUpdate",
    "setLocale"
  ],
  "redactedHostFields": [
    "installPath"
  ],
  "circuitBreaker": {
    "maxCrashes": 3,
    "windowMs": 60000
  },
  "forbiddenStaticPatterns": [
    "eval(",
    "new Function(",
    "Function(",
    "document.write",
    "window.top",
    "window.parent",
    "chrome.webview",
    "webkit.messageHandlers",
    "document.cookie",
    "importScripts(",
    "WebSocket",
    "fetch(",
    "XMLHttpRequest",
    "<script src="
  ]
};
export const CSS_REFERENCE_SPEC = {
  "compilerVersion": "postcss-scope-v1",
  "scopePrefix": ".ting-scope-<scopeId>",
  "scopeIdPattern": "^[a-z0-9]{8,16}$",
  "allowedAtRules": [
    "@media",
    "@container",
    "@supports",
    "@keyframes"
  ],
  "blockedAtRules": [
    "@import",
    "@charset",
    "@namespace",
    "@property",
    "@page",
    "@document",
    "@font-face"
  ],
  "blockedSelectors": [
    "html",
    "body",
    ":host",
    ":global",
    "::part",
    "#__next",
    ".studio-*",
    ".ting-editor-*",
    ".api-ide-*"
  ],
  "blockedProperties": [
    "behavior",
    "-moz-binding"
  ],
  "blockedValues": [
    "position: fixed",
    "expression(",
    "javascript:",
    "vbscript:",
    "attr(",
    "data:image/svg+xml",
    "data:text/html"
  ],
  "allowedUrlSchemes": [
    "asset://<assetId>",
    "/api/v1/assets/<uuid>.<ext>",
    "/launchers/<preset>.<ext>",
    "https://",
    "data:image/(png|jpeg|webp|gif|avif|bmp|x-icon)"
  ],
  "customPropertyNamespacing": "Preserve --ting-*; rewrite author --foo to --ting-<scopeId>-foo",
  "keyframesNamespacing": "@keyframes ting-kf-<scopeId>-<name>",
  "limits": {
    "maxGlobalCssBytes": 65536,
    "maxScopedCssBytes": 16384,
    "zIndexRange": [
      0,
      1000
    ]
  }
};
export const IMPORT_EXPORT_V1_SPEC = {
  "packageFormat": "ting.studio-package.v1",
  "extensions": [
    ".tingstudio",
    ".tingdesign"
  ],
  "designTemplateStrippedFields": [
    "metadata.gameId",
    "metadata.discordRpc.applicationId"
  ],
  "archiveLayout": [
    "manifest.json",
    "project.json",
    "styles/global.css",
    "styles/components/<id>.css",
    "assets/<id>.<ext>",
    "widgets/<id>/{widget.json,widget.js,widget.css,index.html}"
  ],
  "zipLimits": {
    "maxCompressedBytes": 26214400,
    "maxUncompressedBytes": 52428800,
    "maxInflationRatio": 20,
    "maxEntries": 250,
    "maxAssetBytes": 4194304
  },
  "svgAllowedElements": [
    "svg",
    "g",
    "path",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "defs",
    "linearGradient",
    "radialGradient",
    "stop",
    "clipPath",
    "mask",
    "title",
    "desc",
    "use (local #fragment only)"
  ],
  "legacyMigrationSupported": [
    "ting.studio-project.v1",
    "ting.launcher-scene.v2",
    "StudioLauncherDesign"
  ],
  "manifestJsonSchema": {
    "format": "ting.studio-package.v1",
    "packageKind": "'project' | 'design-template'",
    "schemaVersion": "ting.studio-project.v1",
    "name": "string",
    "exportedAt": "ISO-8601 timestamp string",
    "appVersion": "string",
    "files": [
      {
        "path": "string (relative archive path)",
        "bytes": "integer (uncompressed byte length)",
        "sha256": "string (64-char lowercase hex SHA-256)",
        "mimeType": "string"
      }
    ]
  },
  "inlineDataUriPolicy": "Remote project validation accepts base64 raster inline data URIs only (png, jpeg, webp, gif, avif, bmp, x-icon; <= 128 KiB). SVG (data:image/svg+xml) and HTML (data:text/html) data URIs are rejected.",
  "largeExportDelivery": {
    "endpoint": "GET /api/v1/studio/projects/{project}/export?format=<fmt>&packageKind=<kind>&grant=<hmac>",
    "requestOption": "POST /api/v1/studio/projects/{project}/export with delivery: \"url\" (or read X-Ting-Download-Url on binary responses)",
    "grantFormat": "base64url(json).base64url(hmac-sha256)",
    "grantTtlSeconds": 600,
    "maxMcpInlineBytes": 65536,
    "notes": "Stateless signed download grant bound to workspace, project, revision, format, packageKind, and strictAssets. No bearer token is required when presenting a valid grant."
  }
};
export const BRIDGE_V1_SPEC = {
  "protocol": "Ting Launcher Bridge v1",
  "runtimePathPattern": "https://{deliveryOrigin}/launcher-runtime/{projectId}?locale={locale}",
  "limits": {
    "maxMessageBytes": 8192,
    "maxJsonDepth": 4,
    "maxUrlLength": 2048
  },
  "webToHostActions": [
    "ready",
    "play",
    "install",
    "stop",
    "chooseFolder",
    "setLocale",
    "openUrl",
    "selfUpdate",
    "toggleSettings"
  ],
  "actionPayloads": {
    "play": {
      "type": "play",
      "launchArgs": "optional string <= 256 chars (no shell metacharacters | & ; > < ` $ CR LF)"
    },
    "openUrl": {
      "type": "openUrl",
      "url": "https://... (HTTPS only, no embedded username/password, <= 2048 chars)"
    },
    "setLocale": {
      "type": "setLocale",
      "locale": "en | de | es | it | ar | zh | ja | ko | fr | pl"
    }
  },
  "hostToWebMessage": {
    "type": "hostState",
    "fields": {
      "busy": "boolean",
      "canStop": "boolean",
      "progressPercent": "number | null",
      "statusText": "string",
      "transferText": "string",
      "installPath": "string (REDACTED before forwarding to custom widgets)",
      "locale": "string",
      "updateAvailable": "boolean",
      "updateVersion": "string | null",
      "phase": "ready | working | error (optional)"
    }
  },
  "securityRules": [
    "Restrict native WebView NavigationStarting to exact HTTPS {deliveryOrigin}/launcher-runtime/{projectId} paths.",
    "Cancel popups and open external HTTPS links only via validated openUrl actions.",
    "Disable DevTools, default context menus, status bar, and zoom controls on customer release builds.",
    "Maintain full native launcher UI fallback when WebView runtime is unavailable or toggled off.",
    "Custom widgets never call Bridge v1 directly; all widget requests pass through WidgetSandboxHost capability mediation."
  ]
};

const SCOPE_RE = /^[a-z0-9]{8,16}$/;
const TARGET_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const NODE_KIND_SET = new Set(STUDIO_NODE_KINDS);
const CONTAINER_KIND_SET = new Set(["container","frame","slot"]);
const LOCALE_SET = new Set(STUDIO_SUPPORTED_LOCALES);
const WIDGET_CAP_SET = new Set(STUDIO_WIDGET_CAPABILITIES);
const RESERVED_EXE_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const UNSAFE_LAUNCH_ARGS_RE = /[|&;><`$\r\n\u0000-\u001f\u007f]/;

export function deriveScopeIdOffline(projectId) {
  const input = (typeof projectId === 'string' && projectId.trim()) || 'ting-studio-default';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i + 1) * 31;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(36).padStart(6, '0').slice(0, 6) + h2.toString(36).padStart(6, '0').slice(0, 6);
}

function isSafeHttpsUrlOffline(val, maxLen = 2048) {
  if (typeof val !== 'string' || val.length === 0 || val.length > maxLen || CONTROL_CHAR_RE.test(val)) return false;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

/**
 * Pure zero-dependency offline validator for canonical ting.studio-project.v1 documents
 * (with optional legacy ting.launcher-scene.v2 auto-migration check).
 */
export function validateStudioProjectOffline(doc, { migrateLegacy = false } = {}) {
  const diagnostics = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return {
      valid: false,
      schemaVersion: STUDIO_SCHEMA_VERSION,
      diagnostics: [{ code: 'INVALID_DOCUMENT', severity: 'error', path: '$', message: 'Project must be a JSON object.' }],
    };
  }

  if (doc.schema === 'ting.launcher-scene.v2' && migrateLegacy) {
    const legacy = inspectLauncherScene(doc);
    return {
      valid: legacy.valid,
      migratedFrom: 'ting.launcher-scene.v2',
      schemaVersion: STUDIO_SCHEMA_VERSION,
      nodeCount: legacy.nodeCount,
      pageCount: legacy.pageCount,
      diagnostics: legacy.errors.map((message) => ({
        code: 'LEGACY_SCENE_ERROR',
        severity: 'error',
        path: '$',
        message,
      })),
    };
  }

  if (doc.schemaVersion !== STUDIO_SCHEMA_VERSION) {
    diagnostics.push({
      code: 'INVALID_SCHEMA_VERSION',
      severity: 'error',
      path: '$.schemaVersion',
      message: 'schemaVersion must be "' + STUDIO_SCHEMA_VERSION + '".',
    });
  }

  const rawBytes = Buffer.byteLength(JSON.stringify(doc), 'utf8');
  if (rawBytes > 4194304) {
    diagnostics.push({
      code: 'PROJECT_TOO_LARGE',
      severity: 'error',
      path: '$',
      message: 'Serialized project exceeds 4 MiB limit.',
    });
  }

  // Metadata
  if (!doc.metadata || typeof doc.metadata !== 'object' || Array.isArray(doc.metadata)) {
    diagnostics.push({ code: 'MISSING_METADATA', severity: 'error', path: '$.metadata', message: 'metadata is required.' });
  } else {
    const m = doc.metadata;
    if (typeof m.id !== 'string' || !TARGET_ID_RE.test(m.id)) {
      diagnostics.push({ code: 'INVALID_ID', severity: 'error', path: '$.metadata.id', message: 'metadata.id must match /^[a-zA-Z0-9_-]{1,64}$/.' });
    }
    if (typeof m.name !== 'string' || m.name.trim().length < 1 || m.name.length > 80) {
      diagnostics.push({ code: 'INVALID_NAME', severity: 'error', path: '$.metadata.name', message: 'metadata.name must be 1..80 chars.' });
    }
    if (typeof m.defaultLocale !== 'string' || !LOCALE_SET.has(m.defaultLocale)) {
      diagnostics.push({ code: 'INVALID_LOCALE', severity: 'error', path: '$.metadata.defaultLocale', message: 'defaultLocale must be one of the 10 supported locales.' });
    }
    if (m.launcherExeName) {
      const stem = String(m.launcherExeName).trim().replace(/\.(exe|appimage|dmg)$/i, '');
      if (RESERVED_EXE_RE.test(stem) || /[\\/]/.test(stem) || stem.includes('..')) {
        diagnostics.push({ code: 'INVALID_EXE_NAME', severity: 'error', path: '$.metadata.launcherExeName', message: 'launcherExeName uses forbidden characters or reserved OS device name.' });
      }
    }
  }

  // Pages
  const pageIds = new Set();
  if (!Array.isArray(doc.pages) || doc.pages.length < 1 || doc.pages.length > 32) {
    diagnostics.push({ code: 'INVALID_PAGES', severity: 'error', path: '$.pages', message: 'pages must contain 1..32 entries.' });
  } else {
    for (let i = 0; i < doc.pages.length; i += 1) {
      const pg = doc.pages[i];
      if (!pg || typeof pg !== 'object' || typeof pg.id !== 'string' || !TARGET_ID_RE.test(pg.id) || pageIds.has(pg.id)) {
        diagnostics.push({ code: 'INVALID_PAGE', severity: 'error', path: '$.pages[' + i + ']', message: 'Each page requires a unique valid id.' });
      } else {
        pageIds.add(pg.id);
      }
    }
  }

  // Nodes
  const nodes = doc.nodes && typeof doc.nodes === 'object' && !Array.isArray(doc.nodes) ? doc.nodes : null;
  if (!nodes) {
    diagnostics.push({ code: 'MISSING_NODES', severity: 'error', path: '$.nodes', message: 'nodes map is required.' });
  } else {
    const assignedStates = new Set();
    const nodeEntries = Object.entries(nodes);
    if (nodeEntries.length > 500) {
      diagnostics.push({ code: 'MAX_NODES_EXCEEDED', severity: 'error', path: '$.nodes', message: 'nodes exceeds maximum of 500.' });
    }
    for (const [id, n] of nodeEntries) {
      if (!n || typeof n !== 'object') continue;
      if (!NODE_KIND_SET.has(n.kind)) {
        diagnostics.push({ code: 'INVALID_NODE_KIND', severity: 'error', path: '$.nodes.' + id + '.kind', nodeId: id, message: 'Unknown node kind "' + String(n.kind) + '".' });
      }
      if (n.pageScope && n.pageScope !== 'all' && !pageIds.has(n.pageScope)) {
        diagnostics.push({ code: 'BROKEN_PAGE_SCOPE', severity: 'error', path: '$.nodes.' + id + '.pageScope', nodeId: id, message: 'Unknown pageScope "' + String(n.pageScope) + '".' });
      }
      if (Array.isArray(n.children) && n.children.length > 0 && !CONTAINER_KIND_SET.has(n.kind)) {
        diagnostics.push({ code: 'NON_CONTAINER_PARENT', severity: 'error', path: '$.nodes.' + id + '.children', nodeId: id, message: 'Node kind "' + n.kind + '" cannot have children.' });
      }
      if (n.props && typeof n.props === 'object') {
        if (n.props.visual !== undefined) {
          const issue = visualError(n.props.visual, doc.assets?.items ?? {});
          if (issue) diagnostics.push({code:'INVALID_VISUAL', severity:'error', path:'$.nodes.'+id+'.props.visual.'+issue, nodeId:id, message:'Invalid visual setting or missing asset: '+issue});
        }
        const state = n.props.stateScreen;
        if (state !== undefined) {
          if (!isLauncherState(state) || assignedStates.has(state) || !Array.isArray(doc.pages) || !doc.pages.some(p => p?.rootNodeId === id)) {
            diagnostics.push({code:'INVALID_STATE_SCREEN',severity:'error',path:'$.nodes.'+id+'.props.stateScreen',nodeId:id,message:'Assign each launcher state to one page root only.'});
          } else assignedStates.add(state);
        }
        if (typeof n.props.launchArgs === 'string' && (n.props.launchArgs.length > 256 || UNSAFE_LAUNCH_ARGS_RE.test(n.props.launchArgs))) {
          diagnostics.push({ code: 'UNSAFE_LAUNCH_ARGS', severity: 'error', path: '$.nodes.' + id + '.props.launchArgs', nodeId: id, message: 'Unsafe launchArgs characters.' });
        }
        if (typeof n.props.url === 'string' && n.props.url !== '' && !isSafeHttpsUrlOffline(n.props.url)) {
          diagnostics.push({ code: 'UNSAFE_URL', severity: 'error', path: '$.nodes.' + id + '.props.url', nodeId: id, message: 'URL must be a clean https:// URL.' });
        }
      }
      // Nesting depth & cycle guard
      const seen = new Set([id]);
      let cur = n.parentId ?? null;
      let depth = 0;
      while (cur !== null) {
        if (seen.has(cur)) {
          diagnostics.push({ code: 'NODE_TREE_CYCLE', severity: 'error', path: '$.nodes.' + id + '.parentId', nodeId: id, message: 'Circular parent reference detected.' });
          break;
        }
        seen.add(cur);
        depth += 1;
        if (depth > 12) {
          diagnostics.push({ code: 'MAX_NESTING_DEPTH_EXCEEDED', severity: 'error', path: '$.nodes.' + id, nodeId: id, message: 'Node exceeds maximum nesting depth of 12.' });
          break;
        }
        cur = nodes[cur]?.parentId ?? null;
      }
    }
  }

  // Widgets & assets bounds
  const widgets = doc.widgets && typeof doc.widgets === 'object' ? Object.entries(doc.widgets) : [];
  if (widgets.length > 24) {
    diagnostics.push({ code: 'MAX_WIDGETS_EXCEEDED', severity: 'error', path: '$.widgets', message: 'Widgets exceed maximum of 24.' });
  }
  for (const [wid, w] of widgets) {
    if (w && w.sandboxPolicy !== 'allow-scripts') {
      diagnostics.push({ code: 'INVALID_WIDGET_SANDBOX', severity: 'error', path: '$.widgets.' + wid + '.sandboxPolicy', message: 'Widget sandboxPolicy must be strictly "allow-scripts".' });
    }
  }

  const assets = doc.assets?.items && typeof doc.assets.items === 'object' ? Object.entries(doc.assets.items) : [];
  if (assets.length > 200) {
    diagnostics.push({ code: 'MAX_ASSETS_EXCEEDED', severity: 'error', path: '$.assets.items', message: 'Assets exceed maximum of 200.' });
  }

  // CSS size bounds
  if (doc.styles && typeof doc.styles === 'object') {
    if (typeof doc.styles.globalCss === 'string' && Buffer.byteLength(doc.styles.globalCss, 'utf8') > 65536) {
      diagnostics.push({ code: 'CSS_SIZE_EXCEEDED', severity: 'error', path: '$.styles.globalCss', message: 'globalCss exceeds 64 KiB limit.' });
    }
  }

  return {
    valid: diagnostics.every((d) => d.severity !== 'error'),
    schemaVersion: STUDIO_SCHEMA_VERSION,
    nodeCount: nodes ? Object.keys(nodes).length : 0,
    pageCount: pageIds.size,
    diagnostics,
  };
}

const BLOCKED_AT_RULE_RE = /@(import|charset|namespace|property|page|document|font-face)\b/gi;
const BLOCKED_SELECTOR_RE = /(?:^|[\s,>+~])(?:html|body|:host|:global|::part|#__next|\.studio-[a-z0-9_-]*|\.ting-editor-[a-z0-9_-]*|\.api-ide-[a-z0-9_-]*)(?=$|[\s,>+~.:#[\]])/i;
const FORBIDDEN_DECL_VALUE_RE = /(?:expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*image\/svg\+xml|data\s*:\s*text\/html|attr\s*\(|<\/style)/i;

/**
 * Pure zero-dependency offline scoped CSS compiler for MCP (matches Ting Studio's scoping & security rules).
 */
export function compileStudioCssOffline({ scopeId, globalCss = '', componentCss = {}, nodeCss = {}, assets } = {}) {
  const diagnostics = [];
  if (typeof scopeId !== 'string' || !SCOPE_RE.test(scopeId)) {
    return {
      compilerVersion: 'postcss-scope-v1',
      scopeId: String(scopeId ?? ''),
      cssHash: '',
      cssText: '',
      hasErrors: true,
      diagnostics: [{ code: 'CSS_INVALID_SCOPE', severity: 'error', source: 'global', line: 1, column: 1, message: 'scopeId must match /^[a-z0-9]{8,16}$/.' }],
    };
  }

  const scopePrefix = '.ting-scope-' + scopeId;
  const chunks = [];

  function sanitizeBlock(sourceName, rawCss, wrapPrefix) {
    if (typeof rawCss !== 'string' || !rawCss.trim()) return;
    const maxBytes = sourceName === 'global' ? 65536 : 16384;
    if (Buffer.byteLength(rawCss, 'utf8') > maxBytes) {
      diagnostics.push({ code: 'CSS_SIZE_EXCEEDED', severity: 'error', source: sourceName, line: 1, column: 1, message: sourceName + ' exceeds byte limit.' });
      return;
    }
    if (CONTROL_CHAR_RE.test(rawCss)) {
      diagnostics.push({ code: 'CSS_CONTROL_CHAR', severity: 'error', source: sourceName, line: 1, column: 1, message: 'Control characters are forbidden in CSS.' });
      return;
    }

    let cleaned = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
    let match;
    BLOCKED_AT_RULE_RE.lastIndex = 0;
    while ((match = BLOCKED_AT_RULE_RE.exec(cleaned)) !== null) {
      diagnostics.push({
        code: 'CSS_BLOCKED_AT_RULE',
        severity: 'error',
        source: sourceName,
        line: cleaned.slice(0, match.index).split('\n').length,
        column: 1,
        message: 'Disallowed at-rule @' + match[1] + '.',
      });
    }
    cleaned = cleaned.replace(/@(?:import|charset|namespace|property|page|document|font-face)\b[^;{]*(?:;|\{[^}]*\})/gi, '');

    // Rewrite author custom variables (--foo -> --ting-<scopeId>-foo, preserving --ting-*)
    cleaned = cleaned.replace(/--(?!ting-)([a-zA-Z0-9_-]+)/g, '--ting-' + scopeId + '-$1');

    // Handle nodeCss bare declarations vs selector rules
    const normalized = wrapPrefix && !cleaned.includes('{')
      ? wrapPrefix + ' { ' + cleaned + ' }'
      : cleaned;

    const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
    let rMatch;
    while ((rMatch = ruleRe.exec(normalized)) !== null) {
      const rawSelector = rMatch[1].trim();
      const rawDecls = rMatch[2].trim();
      const line = normalized.slice(0, rMatch.index).split('\n').length;

      if (!rawSelector) continue;
      if (BLOCKED_SELECTOR_RE.test(rawSelector)) {
        diagnostics.push({
          code: 'CSS_DISALLOWED_SELECTOR',
          severity: 'error',
          source: sourceName,
          line,
          column: 1,
          message: 'Selector escapes launcher scope: ' + rawSelector,
        });
        continue;
      }

      const safeDecls = [];
      for (const decl of rawDecls.split(';')) {
        const trimmed = decl.trim();
        if (!trimmed) continue;
        const colon = trimmed.indexOf(':');
        if (colon <= 0) continue;
        const prop = trimmed.slice(0, colon).trim().toLowerCase();
        let val = trimmed.slice(colon + 1).trim();

        if (prop === 'behavior' || prop === '-moz-binding') {
          diagnostics.push({ code: 'CSS_BLOCKED_PROPERTY', severity: 'error', source: sourceName, line, column: 1, message: 'Blocked property: ' + prop });
          continue;
        }
        if (prop === 'position' && /^fixed\b/i.test(val)) {
          diagnostics.push({ code: 'CSS_FIXED_POSITION_BLOCKED', severity: 'error', source: sourceName, line, column: 1, message: 'position: fixed is blocked.' });
          continue;
        }
        if (FORBIDDEN_DECL_VALUE_RE.test(val)) {
          diagnostics.push({ code: 'CSS_UNSAFE_VALUE', severity: 'error', source: sourceName, line, column: 1, message: 'Blocked unsafe CSS value on ' + prop });
          continue;
        }
        if (prop === 'z-index') {
          const parsedZ = Number(val);
          if (Number.isFinite(parsedZ)) {
            val = String(Math.max(0, Math.min(1000, Math.round(parsedZ))));
          }
        }
        // Resolve asset:// references when assets manifest is supplied
        val = val.replace(/url\(\s*["']?asset:\/\/([a-zA-Z0-9_-]{1,64})["']?\s*\)/gi, (_m, assetId) => {
          const item = assets?.items?.[assetId];
          if (item?.source?.kind === 'builtin-preset') return 'url("' + item.source.path + '")';
          if (item?.source?.kind === 'cloud' || item?.source?.kind === 'external-https') return 'url("' + item.source.url + '")';
          diagnostics.push({ code: 'CSS_UNKNOWN_ASSET', severity: 'error', source: sourceName, line, column: 1, message: 'Unknown asset://' + assetId });
          return 'none';
        });
        safeDecls.push(prop + ': ' + val);
      }

      if (safeDecls.length === 0) continue;
      const scopedSel = rawSelector
        .split(',')
        .map((part) => {
          const s = part.trim();
          if (!s) return '';
          if (s.startsWith(scopePrefix)) return s;
          if (s === ':root' || s === '.ting-launcher') return scopePrefix;
          return (wrapPrefix || scopePrefix) + ' ' + s;
        })
        .filter(Boolean)
        .join(', ');
      if (scopedSel) {
        chunks.push(scopedSel + ' { ' + safeDecls.join('; ') + '; }');
      }
    }
  }

  sanitizeBlock('global', globalCss, null);

  if (componentCss && typeof componentCss === 'object') {
    for (const [cid, css] of Object.entries(componentCss).sort(([a], [b]) => a.localeCompare(b))) {
      if (!TARGET_ID_RE.test(cid)) {
        diagnostics.push({ code: 'CSS_INVALID_TARGET_ID', severity: 'error', source: 'component:' + cid, line: 1, column: 1, message: 'Invalid component target ID.' });
        continue;
      }
      sanitizeBlock('component:' + cid, css, scopePrefix + ' [data-ting-component="' + cid + '"]');
    }
  }

  if (nodeCss && typeof nodeCss === 'object') {
    for (const [nid, css] of Object.entries(nodeCss).sort(([a], [b]) => a.localeCompare(b))) {
      if (!TARGET_ID_RE.test(nid)) {
        diagnostics.push({ code: 'CSS_INVALID_TARGET_ID', severity: 'error', source: 'node:' + nid, line: 1, column: 1, message: 'Invalid node target ID.' });
        continue;
      }
      sanitizeBlock('node:' + nid, css, scopePrefix + ' [data-ting-node="' + nid + '"]');
    }
  }

  const cssText = chunks.join('\n');
  const cssHash = cssText ? createHash('sha256').update(cssText).digest('hex') : '';
  return {
    compilerVersion: 'postcss-scope-v1',
    scopeId,
    cssHash,
    cssText,
    hasErrors: diagnostics.some((d) => d.severity === 'error'),
    diagnostics,
  };
}

const FORBIDDEN_WIDGET_JS = [
  ['WIDGET_FORBIDDEN_EVAL', /\beval\s*\(/],
  ['WIDGET_FORBIDDEN_FUNCTION', /\bnew\s+Function\s*\(/],
  ['WIDGET_FORBIDDEN_WINDOW_TOP', /\bwindow\s*\.\s*top\b/],
  ['WIDGET_FORBIDDEN_WINDOW_PARENT', /\bwindow\s*\.\s*parent\b/],
  ['WIDGET_FORBIDDEN_WEBVIEW_BRIDGE', /\bchrome\s*\.\s*webview\b/],
  ['WIDGET_FORBIDDEN_WEBKIT_BRIDGE', /\bwebkit\s*\.\s*messageHandlers\b/],
  ['WIDGET_FORBIDDEN_COOKIE', /\bdocument\s*\.\s*cookie\b/],
  ['WIDGET_FORBIDDEN_DOCUMENT_WRITE', /\bdocument\s*\.\s*write(?:ln)?\s*\(/],
  ['WIDGET_FORBIDDEN_FETCH', /(?:^|[^.\w$])fetch\s*\(/],
  ['WIDGET_FORBIDDEN_XHR', /\bXMLHttpRequest\b/],
  ['WIDGET_FORBIDDEN_WEBSOCKET', /\bnew\s+WebSocket\s*\(/],
];

export function validateWidgetManifestOffline(manifest, inlineBundle) {
  const diagnostics = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { valid: false, bundleBytes: 0, diagnostics: [{ code: 'WIDGET_INVALID_MANIFEST', severity: 'error', field: '$', message: 'Manifest must be an object.' }] };
  }
  if (manifest.schemaVersion !== "ting.widget.v1") {
    diagnostics.push({ code: 'WIDGET_INVALID_SCHEMA_VERSION', severity: 'error', field: 'schemaVersion', message: 'schemaVersion must be "ting.widget.v1".' });
  }
  if (manifest.sandboxPolicy !== 'allow-scripts') {
    diagnostics.push({ code: 'WIDGET_INVALID_SANDBOX', severity: 'error', field: 'sandboxPolicy', message: 'sandboxPolicy must be strictly "allow-scripts".' });
  }
  if (!Array.isArray(manifest.capabilities) || !manifest.capabilities.every((c) => WIDGET_CAP_SET.has(c))) {
    diagnostics.push({ code: 'WIDGET_UNKNOWN_CAPABILITY', severity: 'error', field: 'capabilities', message: 'Widget declares an unknown capability.' });
  }
  let bundleBytes = 0;
  if (inlineBundle && typeof inlineBundle === 'object') {
    const js = typeof inlineBundle.js === 'string' ? inlineBundle.js : '';
    const html = typeof inlineBundle.html === 'string' ? inlineBundle.html : '';
    const css = typeof inlineBundle.css === 'string' ? inlineBundle.css : '';
    bundleBytes = Buffer.byteLength(js, 'utf8') + Buffer.byteLength(html, 'utf8') + Buffer.byteLength(css, 'utf8');
    if (bundleBytes > 131072) {
      diagnostics.push({ code: 'WIDGET_BUNDLE_TOO_LARGE', severity: 'error', field: 'inlineBundle', message: 'Bundle exceeds 128 KiB.' });
    }
    for (const [code, re] of FORBIDDEN_WIDGET_JS) {
      if (re.test(js)) diagnostics.push({ code, severity: 'error', field: 'inlineBundle.js', message: 'Forbidden widget API matched: ' + code });
    }
    if (/<script\b|<iframe\b|\bon[a-z]+\s*=/i.test(html)) {
      diagnostics.push({ code: 'WIDGET_FORBIDDEN_HTML', severity: 'error', field: 'inlineBundle.html', message: 'Forbidden HTML tag or inline event handler.' });
    }
  }
  return { valid: diagnostics.every((d) => d.severity !== 'error'), bundleBytes, diagnostics };
}
