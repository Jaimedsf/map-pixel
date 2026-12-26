// Lê a foto da tela do carro e diz onde tocar na mesa do Mac. Uso: foto.png texto "x, y, largura, altura"
import AppKit
import Vision

let a = CommandLine.arguments
guard let image = NSImage(contentsOfFile: a[1])?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { exit(2) }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false
try VNImageRequestHandler(cgImage: image).perform([request])
let found = (request.results ?? []).compactMap { r in r.topCandidates(1).first.map { ($0.string, r.boundingBox) } }
guard let hit = found.first(where: { $0.0.localizedCaseInsensitiveContains(a[2]) }) else {
    FileHandle.standardError.write("lido: \(found.map(\.0))\n".data(using: .utf8)!)
    exit(1)
}
let w = a[3].split(separator: ",").map { Double($0.trimmingCharacters(in: .whitespaces))! }
// A tela fica no centro da janela, em meia escala, abaixo da barra de título.
let x = w[0] + w[2] / 2 + (hit.1.midX - 0.5) * Double(image.width) / 2
let y = w[1] + w[3] / 2 + 21 + (0.5 - hit.1.midY) * Double(image.height) / 2
print(Int(x.rounded()), Int(y.rounded()))
