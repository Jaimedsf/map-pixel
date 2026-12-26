import AVFoundation
import Capacitor
import CoreLocation
import UIKit

/// Partes que o navegador não oferece: GPS com a tela apagada, bússola, voz e tela acesa.
@objc(DevicePlugin)
public class DevicePlugin: CAPInstancePlugin, CAPBridgedPlugin, CLLocationManagerDelegate, AVSpeechSynthesizerDelegate {
    public let identifier = "DevicePlugin"
    public let jsName = "Device"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "startLocation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopLocation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startHeading", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTrip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hush", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "car", returnType: CAPPluginReturnPromise)
    ]

    private let location = CLLocationManager()
    private let voice = AVSpeechSynthesizer()
    private var wanted = false
    private var retries = 0

    override public func load() {
        location.delegate = self
        location.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        location.activityType = .automotiveNavigation
        location.pausesLocationUpdatesAutomatically = false
        location.headingFilter = 3
        voice.delegate = self
        Car.shared.onScreen = { [weak self] on in self?.notifyListeners("car", data: ["on": on], retainUntilConsumed: true) }
        Car.shared.onTouch = { [weak self] event, data in self?.notifyListeners(event, data: data) }
    }

    // MARK: - GPS

    @objc func startLocation(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.wanted = true
            self.begin()
            call.resolve()
        }
    }

    @objc func stopLocation(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.wanted = false
            self.location.stopUpdatingLocation()
            call.resolve()
        }
    }

    @objc func startHeading(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if CLLocationManager.headingAvailable() { self.location.startUpdatingHeading() }
            call.resolve()
        }
    }

    /// Durante a viagem, a tela não apaga sozinha; numa viagem real, o GPS segue mesmo com o app em segundo plano.
    @objc func setTrip(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        let real = call.getBool("real") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            self.location.allowsBackgroundLocationUpdates = on && real
            self.location.showsBackgroundLocationIndicator = on && real
            // Se o iPhone tiver parado de mandar posições, a viagem recomeça a recebê-las.
            if on && real { self.location.stopUpdatingLocation(); self.begin() }
            call.resolve()
        }
    }

    private func begin() {
        guard wanted else { return }
        switch location.authorizationStatus {
        case .notDetermined: location.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways: location.startUpdatingLocation()
        default: notifyListeners("locationError", data: ["denied": true, "status": location.authorizationStatus.rawValue])
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { begin() }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        retries = 0
        for l in locations where l.horizontalAccuracy >= 0 {
            var fix: [String: Any] = [
                "lon": l.coordinate.longitude, "lat": l.coordinate.latitude, "accuracy": l.horizontalAccuracy
            ]
            if l.speed >= 0 { fix["speed"] = l.speed }
            if l.course >= 0 { fix["heading"] = l.course }
            notifyListeners("location", data: fix)
        }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // locationUnknown é passageiro: o iPhone continua tentando sozinho.
        guard (error as? CLError)?.code != .locationUnknown else { return }
        // Com a permissão dada, uma recusa também é passageira (logo depois de ligar o iPhone): tenta de novo.
        let allowed = [.authorizedWhenInUse, .authorizedAlways].contains(location.authorizationStatus)
        if allowed, (error as? CLError)?.code == .denied, retries < 10 {
            retries += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.begin() }
            return
        }
        notifyListeners("locationError", data: [
            "denied": (error as? CLError)?.code == .denied,
            "status": location.authorizationStatus.rawValue, "code": (error as NSError).code
        ])
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateHeading heading: CLHeading) {
        guard heading.headingAccuracy >= 0 else { return }
        notifyListeners("heading", data: ["deg": heading.trueHeading >= 0 ? heading.trueHeading : heading.magneticHeading])
    }

    // MARK: - CarPlay

    @objc func car(_ call: CAPPluginCall) {
        let data = call.options as? [String: Any] ?? [:]
        DispatchQueue.main.async {
            Car.shared.receive(data)
            call.resolve()
        }
    }

    // MARK: - Voz

    @objc func speak(_ call: CAPPluginCall) {
        let line = AVSpeechUtterance(string: call.getString("text") ?? "")
        line.voice = AVSpeechSynthesisVoice(language: "pt-BR")
        line.pitchMultiplier = min(2, max(0.5, call.getFloat("pitch") ?? 1))
        line.rate = min(AVSpeechUtteranceMaximumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * (call.getFloat("rate") ?? 1))
        let wait = call.getBool("wait") ?? false
        DispatchQueue.main.async {
            if !wait { self.voice.stopSpeaking(at: .immediate) }
            // Abaixa a música enquanto o copiloto fala, em vez de pará-la.
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
            try? session.setActive(true)
            self.voice.speak(line)
            call.resolve(["voice": line.voice?.identifier ?? ""])
        }
    }

    @objc func hush(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.voice.stopSpeaking(at: .immediate)
            call.resolve()
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { ended() }
    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { ended() }

    private func ended() {
        DispatchQueue.main.async {
            guard !self.voice.isSpeaking else { return }
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            self.notifyListeners("quiet", data: [:])
        }
    }
}
