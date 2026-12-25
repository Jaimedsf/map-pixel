import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MapViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

class MapViewController: CAPBridgeViewController {
    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let config = super.webViewConfiguration(for: instanceConfiguration)
        // A navegação precisa continuar com o app em segundo plano.
        if #available(iOS 17.0, *) { config.preferences.inactiveSchedulingPolicy = .none }
        return config
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DevicePlugin())
    }
}
