import Foundation
import CoreImage
import AppKit

let arguments = CommandLine.arguments
guard arguments.count == 3 else {
    fputs("Usage: swift make_qr.swift <url> <output.png>\n", stderr)
    exit(2)
}

let message = arguments[1]
let output = arguments[2]
guard let data = message.data(using: .utf8),
      let filter = CIFilter(name: "CIQRCodeGenerator") else {
    fputs("Could not create QR generator\n", stderr)
    exit(1)
}

filter.setValue(data, forKey: "inputMessage")
filter.setValue("H", forKey: "inputCorrectionLevel")
guard let code = filter.outputImage else {
    fputs("Could not encode URL\n", stderr)
    exit(1)
}

let scaled = code.transformed(by: CGAffineTransform(scaleX: 16, y: 16))
let representation = NSCIImageRep(ciImage: scaled)
let image = NSImage(size: representation.size)
image.addRepresentation(representation)
guard let tiff = image.tiffRepresentation,
      let bitmap = NSBitmapImageRep(data: tiff),
      let png = bitmap.representation(using: .png, properties: [:]) else {
    fputs("Could not render PNG\n", stderr)
    exit(1)
}

do {
    try png.write(to: URL(fileURLWithPath: output))
} catch {
    fputs("Could not save QR code: \(error.localizedDescription)\n", stderr)
    exit(1)
}
