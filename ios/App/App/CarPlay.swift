import CarPlay
import MapKit
import UIKit

/// Recebe do app (src/services/car.ts) o que mostrar e mantém a tela do carro em dia.
final class Car: NSObject, CPMapTemplateDelegate {
    static let shared = Car()

    var onScreen: ((Bool) -> Void)?
    /// Toques na tela do carro: carEnd, carVoice, carList e carGo.
    var onTouch: ((String, [String: Any]) -> Void)?

    private let map = CarMapView()
    private var controller: CPInterfaceController?
    private var template: CPMapTemplate?
    private var trip: CPTrip?
    private var session: CPNavigationSession?
    private var maneuver: (key: String, value: CPManeuver)?
    private var alert: CPNavigationAlert?
    private var dismissed = false
    private var visible = false
    private var asked = Date.distantPast
    private var places: [(name: String, detail: String)] = []
    private var list: CPListTemplate?
    private var voice = true

    func connect(_ controller: CPInterfaceController, _ window: CPWindow) {
        let host = UIViewController()
        host.view = map
        window.rootViewController = host
        let template = CPMapTemplate()
        template.mapDelegate = self
        template.hidesButtonsWithNavigationBar = false // a voz fica sempre à mão
        template.guidanceBackgroundColor = map.look.bg
        template.tripEstimateStyle = map.look.dark ? .dark : .light
        self.controller = controller
        self.template = template
        dressIdle()
        showVoice()
        controller.setRootTemplate(template, animated: false, completion: nil)
        onScreen?(true)
    }

    func disconnect() {
        session = nil; trip = nil; maneuver = nil; alert = nil; template = nil; controller = nil; list = nil
        onScreen?(false)
    }

    func receive(_ d: [String: Any]) {
        switch d["kind"] as? String {
        case "style": style(d)
        case "tile": map.add(d)
        case "me": map.move(d)
        case "trip": begin(d)
        case "guide": guide(d)
        case "alert": warn(d)
        case "calm": calm()
        case "voice": voice = d["voice"] as? Bool ?? true; showVoice()
        case "places": fill(d["list"] as? [[String: Any]] ?? [])
        case "notice": notice(d["text"] as? String ?? "")
        case "end": end(arrived: d["arrived"] as? Bool ?? false)
        default: break
        }
    }

    private func style(_ d: [String: Any]) {
        map.look = CarLook(d)
        template?.guidanceBackgroundColor = map.look.bg
        template?.tripEstimateStyle = map.look.dark ? .dark : .light
        maneuver = nil // a seta muda de cor com o mundo
    }

    // MARK: - Viagem

    private func begin(_ d: [String: Any]) {
        guard let template else { return }
        if session != nil { end(arrived: false) }
        let name = d["name"] as? String ?? "Destino"
        let to = d["to"] as? [Double] ?? [0, 0]
        let destination = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: to[1], longitude: to[0])))
        destination.name = name
        let trip = CPTrip(origin: MKMapItem.forCurrentLocation(), destination: destination, routeChoices: [
            CPRouteChoice(summaryVariants: [name], additionalInformationVariants: [], selectionSummaryVariants: [name])
        ])
        self.trip = trip
        session = template.startNavigationSession(for: trip)
        template.updateEstimates(estimates(d["length"], d["duration"], whole: true), for: trip)
        template.leadingNavigationBarButtons = [CPBarButton(title: "Sair") { [weak self] _ in self?.onTouch?("carEnd", [:]) }]
        template.automaticallyHidesNavigationBar = true
        if list != nil { list = nil; controller?.popToRootTemplate(animated: true, completion: nil) }
    }

    private func guide(_ d: [String: Any]) {
        guard let template, let trip, let session else { return }
        let street = d["street"] as? String ?? "", turn = d["turn"] as? String ?? ""
        let key = "\(d["index"] ?? "")|\(turn)|\(street)"
        let next = estimates(d["toNext"], nil)
        if maneuver?.key != key {
            let m = CPManeuver()
            m.instructionVariants = [street]
            m.symbolImage = UIImage(systemName: Self.symbols[turn] ?? "arrow.up", withConfiguration: UIImage.SymbolConfiguration(pointSize: 36, weight: .black))?.withTintColor(map.look.dark ? .white : .black, renderingMode: .alwaysOriginal)
            m.initialTravelEstimates = next
            maneuver = (key, m)
            session.upcomingManeuvers = [m]
        }
        if let m = maneuver?.value { session.updateEstimates(next, for: m) }
        template.updateEstimates(estimates(d["remaining"], d["time"], whole: true), for: trip)
    }

    private func end(arrived: Bool) {
        calm()
        if arrived { session?.finishTrip() } else { session?.cancelTrip() }
        session = nil; trip = nil; maneuver = nil
        dressIdle()
        map.clearLine()
    }

    /// Distâncias redondas, como as que a tela do iPhone mostra. A da viagem inteira (`whole`) vai sempre em km.
    private func estimates(_ meters: Any?, _ seconds: Any?, whole: Bool = false) -> CPTravelEstimates {
        let m = max(0, (meters as? NSNumber)?.doubleValue ?? 0)
        let distance = whole || m >= 995 ? Measurement(value: (m / 100).rounded() / 10, unit: UnitLength.kilometers)
            : Measurement(value: (m / 10).rounded() * 10, unit: UnitLength.meters)
        // Sem previsão de tempo, o CarPlay espera um valor negativo.
        return CPTravelEstimates(distanceRemaining: distance, timeRemaining: (seconds as? NSNumber)?.doubleValue ?? -1)
    }

    private static let symbols = [
        "slight-right": "arrow.up.right", "right": "arrow.turn.up.right", "sharp-right": "arrow.turn.right.down", "uturn": "arrow.uturn.down",
        "sharp-left": "arrow.turn.left.down", "left": "arrow.turn.up.left", "slight-left": "arrow.up.left", "merge": "arrow.merge",
        "roundabout": "arrow.triangle.capsulepath", "roundabout-exit": "arrow.up.right", "ferry": "ferry.fill", "arrive": "flag.checkered"
    ]

    // MARK: - Destinos e voz

    private func dressIdle() {
        template?.automaticallyHidesNavigationBar = false
        template?.leadingNavigationBarButtons = [CPBarButton(title: "Destinos") { [weak self] _ in self?.openPlaces() }]
    }

    private func openPlaces() {
        let new = CPListTemplate(title: "Últimos destinos", sections: [section()])
        new.emptyViewTitleVariants = ["Nenhum destino ainda"]
        new.emptyViewSubtitleVariants = ["Escolha um lugar no iPhone e ele aparece aqui."]
        list = new
        controller?.pushTemplate(new, animated: true, completion: nil)
        onTouch?("carList", [:]) // atualiza as distâncias
    }

    private func fill(_ rows: [[String: Any]]) {
        places = rows.map { ($0["name"] as? String ?? "", $0["detail"] as? String ?? "") }
        list?.updateSections([section()])
    }

    private func section() -> CPListSection {
        let pin = badge("mappin", .systemRed)
        return CPListSection(items: places.enumerated().map { index, place in
            let item = CPListItem(text: place.name, detailText: place.detail, image: pin)
            // A lista mostra que está trabalhando até a viagem começar ou o aviso aparecer.
            item.handler = { [weak self] _, done in
                self?.note("destino \(index)")
                self?.onTouch?("carGo", ["index": index])
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { done() }
            }
            return item
        })
    }

    /// Símbolo branco num disco colorido, já desenhado: o CarPlay troca a cor dos símbolos soltos.
    /// Com `hollow`, o símbolo é um recorte no disco.
    private func badge(_ symbol: String, _ color: UIColor, hollow: Bool = false) -> UIImage {
        let side: CGFloat = 44
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { _ in
            color.setFill()
            UIBezierPath(ovalIn: CGRect(x: 0, y: 0, width: side, height: side)).fill()
            let config = UIImage.SymbolConfiguration(pointSize: side * 0.45, weight: .semibold)
            guard let icon = UIImage(systemName: symbol, withConfiguration: config)?.withTintColor(.white, renderingMode: .alwaysOriginal) else { return }
            let at = CGPoint(x: (side - icon.size.width) / 2, y: (side - icon.size.height) / 2)
            if hollow { icon.draw(at: at, blendMode: .destinationOut, alpha: 1) } else { icon.draw(at: at) }
        }.withRenderingMode(.alwaysOriginal)
    }

    private func showVoice() {
        let button = CPMapButton { [weak self] _ in self?.note("voz"); self?.onTouch?("carVoice", [:]) }
        let symbol = voice ? "speaker.wave.2.fill" : "speaker.slash.fill"
        let color = voice ? UIColor(white: 0.15, alpha: 1) : UIColor.systemRed
        button.image = badge(symbol, color)
        // Selecionado (carros com botão giratório), o fundo clareia e a imagem comum vira um disco vazio.
        button.focusedImage = badge(symbol, color, hollow: true)
        template?.mapButtons = [button]
    }

    private func notice(_ text: String) {
        let ok = CPAlertAction(title: "Entendi", style: .default) { [weak self] _ in self?.controller?.dismissTemplate(animated: true, completion: nil) }
        controller?.presentTemplate(CPAlertTemplate(titleVariants: [text], actions: [ok]), animated: true, completion: nil)
    }

    // MARK: - Alerta de radar

    private func warn(_ d: [String: Any]) {
        guard let template, !dismissed else { return }
        let title = [d["title"] as? String ?? ""], detail = [d["detail"] as? String ?? ""]
        if let alert {
            alert.updateTitleVariants(title, subtitleVariants: detail)
            // O CarPlay às vezes ignora o pedido, sem avisar: se o alerta não apareceu, pede de novo.
            guard !visible, Date().timeIntervalSince(asked) > 1.5 else { return }
            self.alert = nil
            template.dismissNavigationAlert(animated: false) { _ in }
        }
        let icon = UIImage(systemName: "camera.fill")?.withTintColor(.systemRed, renderingMode: .alwaysOriginal)
        let ok = CPAlertAction(title: "Entendi", style: .destructive) { [weak self] _ in self?.dismissed = true }
        let new = CPNavigationAlert(titleVariants: title, subtitleVariants: detail, image: icon, primaryAction: ok, secondaryAction: nil, duration: 0)
        alert = new; visible = false; asked = Date()
        note("alerta pedido")
        template.present(navigationAlert: new, animated: true)
    }

    private func calm() {
        dismissed = false
        guard alert != nil else { return }
        alert = nil; visible = false
        template?.dismissNavigationAlert(animated: true) { _ in }
    }

    func mapTemplate(_ mapTemplate: CPMapTemplate, didShow navigationAlert: CPNavigationAlert) {
        note("alerta na tela")
        if navigationAlert === alert { visible = true }
    }

    func mapTemplate(_ mapTemplate: CPMapTemplate, didDismiss navigationAlert: CPNavigationAlert, dismissalContext: CPNavigationAlert.DismissalContext) {
        note("alerta saiu, motivo \(dismissalContext.rawValue)")
        // Se o radar ainda estiver à frente e não foi a pessoa que fechou, o próximo aviso mostra de novo.
        if navigationAlert === alert { alert = nil; visible = false }
    }

    private func note(_ text: String) {
        #if DEBUG
        print("CARPLAY \(text)")
        #endif
    }
}

@objc(CarScene)
class CarScene: UIResponder, CPTemplateApplicationSceneDelegate {
    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect controller: CPInterfaceController, to window: CPWindow) {
        Car.shared.connect(controller, window)
    }

    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnect controller: CPInterfaceController, from window: CPWindow) {
        Car.shared.disconnect()
    }
}

// MARK: - Mapa

/// Cores do mundo escolhido no iPhone.
struct CarLook {
    var dark = true
    var bg = UIColor(hex: "#262a25")
    var land = [UIColor(hex: "#c9c8c4")], water = [UIColor(hex: "#424fc6")], grass = [UIColor(hex: "#669c3f")]
    var wood = [UIColor(hex: "#437631")], sand = [UIColor(hex: "#e4d39c")]
    var roads = ["#8f8f8f", "#8f8f8f", "#7d7d80", "#6b6b70"].map { UIColor(hex: $0) }
    var casing = UIColor(hex: "#5a5a5c"), route = UIColor(hex: "#3f8cff"), routeCasing = UIColor(hex: "#173f94")
    var sprite: UIImage?

    init() {}
    init(_ d: [String: Any]) {
        func one(_ k: String, _ old: UIColor) -> UIColor { (d[k] as? String).map { UIColor(hex: $0) } ?? old }
        func many(_ k: String, _ old: [UIColor]) -> [UIColor] { (d[k] as? [String])?.map { UIColor(hex: $0) } ?? old }
        dark = d["dark"] as? Bool ?? true
        bg = one("bg", bg); casing = one("casing", casing); route = one("route", route); routeCasing = one("routeCasing", routeCasing)
        land = many("land", land); water = many("water", water); grass = many("grass", grass); wood = many("wood", wood); sand = many("sand", sand)
        let r = many("roads", roads)
        if r.count == roads.count { roads = r }
        sprite = (d["sprite"] as? String).flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0) }
    }
}

extension UIColor {
    /// "#rgb" ou "#rrggbb".
    convenience init(hex: String) {
        var s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        let v = UInt32(s.prefix(6), radix: 16) ?? 0
        self.init(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
}

/// Desenha o mapa pequeno e amplia sem suavizar: é daí que vem a cara de pixel. Nada de WebGL aqui.
final class CarMapView: UIView {
    /// Cada pixel do desenho ocupa este tanto da tela do carro.
    private static let block: CGFloat = 2
    /// Metros visíveis na altura da tela.
    private static let reach: CGFloat = 480
    private static let tileMeters: CGFloat = 40_075_016 / 16_384

    private struct Tile { let x: Double, y: Double; let water, grass, wood, sand: CGPath; let roads: [CGPath] }

    var look = CarLook() { didSet { redraw() } }
    private var tiles: [String: Tile] = [:]
    private var line: [Double] = []
    private var target: (x: Double, y: Double, turn: Double)?
    private var shown: (x: Double, y: Double, turn: Double)?
    private var shrink: CGFloat = 1
    private var link: CADisplayLink?
    private let picture = UIImageView()

    override init(frame: CGRect) {
        super.init(frame: frame)
        picture.layer.magnificationFilter = .nearest
        picture.contentMode = .scaleToFill
        addSubview(picture)
    }
    required init?(coder: NSCoder) { fatalError("não usado") }

    override func layoutSubviews() {
        super.layoutSubviews()
        picture.frame = bounds
        redraw()
    }
    override func safeAreaInsetsDidChange() { super.safeAreaInsetsDidChange(); redraw() }

    // MARK: Dados

    func add(_ d: [String: Any]) {
        guard let x = (d["x"] as? NSNumber)?.doubleValue, let y = (d["y"] as? NSNumber)?.doubleValue else { return }
        // Coordenadas dentro do bloco (0 a 1); a posição do bloco entra na hora de desenhar.
        func path(_ rings: [[Double]], closed: Bool) -> CGPath {
            let p = CGMutablePath()
            for r in rings where r.count >= 4 {
                p.move(to: CGPoint(x: r[0], y: r[1]))
                for i in stride(from: 2, to: r.count - 1, by: 2) { p.addLine(to: CGPoint(x: r[i], y: r[i + 1])) }
                if closed { p.closeSubpath() }
            }
            return p
        }
        let area = { (k: String) in path(d[k] as? [[Double]] ?? [], closed: true) }
        let roads = d["roads"] as? [[String: Any]] ?? []
        let bySize = (0...3).map { size in
            path(roads.filter { ($0["size"] as? NSNumber)?.intValue == size }.compactMap { $0["line"] as? [Double] }, closed: false)
        }
        tiles["\(Int(x))/\(Int(y))"] = Tile(x: x, y: y, water: area("water"), grass: area("grass"), wood: area("wood"), sand: area("sand"), roads: bySize)
        redraw()
    }

    func move(_ d: [String: Any]) {
        guard let at = d["at"] as? [Double], at.count == 2 else { return }
        shrink = CGFloat((d["scale"] as? NSNumber)?.doubleValue ?? 1)
        line = d["line"] as? [Double] ?? []
        target = (at[0], at[1], (d["heading"] as? NSNumber)?.doubleValue ?? 0)
        tiles = tiles.filter { abs($0.value.x - floor(at[0])) <= 2 && abs($0.value.y - floor(at[1])) <= 2 }
        if shown == nil || hypot(shown!.x - at[0], shown!.y - at[1]) > 0.15 { shown = target }
        guard link == nil else { return }
        let l = CADisplayLink(target: self, selector: #selector(step))
        l.preferredFrameRateRange = CAFrameRateRange(minimum: 8, maximum: 15, preferred: 12)
        l.add(to: .main, forMode: .common)
        link = l
    }

    func clearLine() { line = []; redraw() }

    /// Leva você até a última posição aos poucos; parado, não gasta bateria.
    @objc private func step() {
        guard window != nil, let t = target, var s = shown else { link?.invalidate(); link = nil; return }
        let turn = (t.turn - s.turn + 540).truncatingRemainder(dividingBy: 360) - 180
        s.x += (t.x - s.x) * 0.16; s.y += (t.y - s.y) * 0.16; s.turn += turn * 0.2
        shown = s
        redraw()
        if hypot(t.x - s.x, t.y - s.y) < 0.0002, abs(turn) < 0.5 { link?.invalidate(); link = nil }
    }

    // MARK: Desenho

    private func redraw() {
        let size = CGSize(width: ceil(bounds.width / Self.block), height: ceil(bounds.height / Self.block))
        guard size.width > 1, size.height > 1 else { return }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        picture.image = UIGraphicsImageRenderer(size: size, format: format).image { draw(in: $0.cgContext, size) }
    }

    private func draw(in g: CGContext, _ size: CGSize) {
        g.setShouldAntialias(false)
        g.interpolationQuality = .none
        g.setFillColor(look.land[0].cgColor)
        g.fill(CGRect(origin: .zero, size: size))
        guard let me = shown else { return }

        // Você fica no meio da área livre, mais embaixo, para ver o que vem pela frente.
        let free = safeAreaLayoutGuide.layoutFrame
        let anchor = CGPoint(x: free.midX / Self.block, y: (free.minY + free.height * 0.72) / Self.block)
        let zoom = size.height / Self.reach * Self.tileMeters * shrink // pixels por bloco do mapa
        let place = CGAffineTransform(translationX: anchor.x, y: anchor.y).rotated(by: -CGFloat(me.turn) * .pi / 180).scaledBy(x: zoom, y: zoom)
        func on(_ t: Tile) -> CGAffineTransform { place.translatedBy(x: CGFloat(t.x - me.x), y: CGFloat(t.y - me.y)) }

        let screen = CGRect(origin: .zero, size: size)
        speckle(g, look.land, me, place, screen)
        for (areas, colors) in [(\Tile.sand, look.sand), (\Tile.grass, look.grass), (\Tile.wood, look.wood), (\Tile.water, look.water)] {
            for t in tiles.values where !t[keyPath: areas].isEmpty {
                var m = on(t)
                guard let shape = t[keyPath: areas].copy(using: &m), shape.boundingBox.intersects(screen) else { continue }
                g.saveGState()
                g.addPath(shape); g.clip()
                g.setFillColor(colors[0].cgColor); g.fill(screen)
                speckle(g, colors, me, place, screen)
                g.restoreGState()
            }
        }

        g.setLineCap(.round); g.setLineJoin(.round)
        let widths: [CGFloat] = [4, 6, 8, 10]
        // Primeiro todas as bordas, depois o asfalto, para os cruzamentos ficarem limpos.
        for border in [true, false] {
            for size in 0...3 {
                for t in tiles.values {
                    var m = on(t)
                    guard let road = t.roads[size].copy(using: &m) else { continue }
                    g.addPath(road)
                }
                g.setLineWidth(widths[size] + (border ? 2 : 0))
                g.setStrokeColor((border ? look.casing : look.roads[size]).cgColor)
                g.strokePath()
            }
        }

        if line.count >= 4 {
            let route = CGMutablePath()
            for i in stride(from: 0, to: line.count - 1, by: 2) {
                let p = CGPoint(x: line[i] - me.x, y: line[i + 1] - me.y).applying(place)
                if i == 0 { route.move(to: p) } else { route.addLine(to: p) }
            }
            for (width, color) in [(CGFloat(10), look.routeCasing), (6, look.route)] {
                g.addPath(route); g.setLineWidth(width); g.setStrokeColor(color.cgColor); g.strokePath()
            }
        }
        look.sprite?.draw(in: CGRect(x: (anchor.x - 12).rounded(), y: (anchor.y - 12).rounded(), width: 24, height: 24))
    }

    /// Quadradinhos presos ao chão, com as cores da textura do mundo.
    private func speckle(_ g: CGContext, _ colors: [UIColor], _ me: (x: Double, y: Double, turn: Double), _ place: CGAffineTransform, _ screen: CGRect) {
        guard colors.count > 1 else { return }
        let cell = 9 / Double(Self.tileMeters * shrink)
        let seen = g.boundingBoxOfClipPath.intersection(screen)
        guard !seen.isEmpty else { return }
        let ground = seen.applying(place.inverted())
        let x0 = Int(((me.x + ground.minX) / cell).rounded(.down)), x1 = Int(((me.x + ground.maxX) / cell).rounded(.up))
        let y0 = Int(((me.y + ground.minY) / cell).rounded(.down)), y1 = Int(((me.y + ground.maxY) / cell).rounded(.up))
        guard (x1 - x0) * (y1 - y0) < 12_000, x1 > x0, y1 > y0 else { return }
        var groups = Array(repeating: CGMutablePath(), count: colors.count)
        for i in groups.indices { groups[i] = CGMutablePath() }
        for x in x0..<x1 {
            for y in y0..<y1 {
                var h = UInt32(truncatingIfNeeded: x &* 73_856_093 ^ y &* 19_349_663)
                h ^= h >> 13; h = h &* 0x5bd1_e995; h ^= h >> 15
                let c = Int(h % UInt32(colors.count))
                if c > 0 { groups[c].addRect(CGRect(x: Double(x) * cell - me.x, y: Double(y) * cell - me.y, width: cell, height: cell), transform: place) }
            }
        }
        for c in 1..<colors.count { g.addPath(groups[c]); g.setFillColor(colors[c].cgColor); g.fillPath() }
    }
}
