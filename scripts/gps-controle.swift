// App mínimo de comparação: só recebe o GPS. Se ele também não andar, a falha é do simulador.
import CoreLocation
import UIKit

@main
class Controle: UIResponder, UIApplicationDelegate, CLLocationManagerDelegate {
    var window: UIWindow?
    let gps = CLLocationManager()

    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        setvbuf(stdout, nil, _IONBF, 0)
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = UIViewController()
        window?.makeKeyAndVisible()
        gps.delegate = self
        gps.desiredAccuracy = kCLLocationAccuracyBest
        return true
    }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        print("CONTROLE permissão \(m.authorizationStatus.rawValue)")
        m.startUpdatingLocation()
    }
    func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) {
        for p in l { print("CONTROLE posição \(p.coordinate.latitude),\(p.coordinate.longitude) \(p.speed)") }
    }
    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) { print("CONTROLE erro \(e)") }
}
