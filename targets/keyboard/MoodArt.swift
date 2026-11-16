import UIKit

/// The picture of a mood, from the bundled assets: a Flittry mascot (Mascots.xcassets, its ball
/// fills 70% of the image) or a custom mood's face (Faces.xcassets, its ball fills 300/512 of the
/// image, `scripts/make-keyboard-faces.py`). `scale` is how much bigger than a mascot's box to
/// draw it so both balls come out the same size.
struct MoodArt {
    let image: UIImage?
    let scale: CGFloat

    static let faceScale: CGFloat = 0.7 * 512 / 300

    static func flittry(_ mood: Mood, gray: Bool = false) -> MoodArt {
        MoodArt(image: UIImage(named: "mascot-\(mood.rawValue)\(gray ? "-gray" : "")"), scale: 1)
    }

    /// The same picture in gray (the moods not under the finger in the space bar's slider). The
    /// mascots have gray copies bundled; a face is turned gray once, then kept.
    var gray: UIImage? {
        guard let image else { return nil }
        if let cached = Self.grays.object(forKey: image) { return cached }
        // Plain drawing, no Core Image: a CIContext sets up GPU resources (often 10-20 MB) that a
        // keyboard, with its small memory limit, can't afford for a few faces (2026-11-16).
        // Same look: the colors' saturation taken away, the face's own transparency kept.
        let format = UIGraphicsImageRendererFormat()
        format.scale = image.scale
        let rect = CGRect(origin: .zero, size: image.size)
        let gray = UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
            image.draw(in: rect)
            UIColor.gray.setFill()
            UIRectFillUsingBlendMode(rect, .saturation)
            image.draw(in: rect, blendMode: .destinationIn, alpha: 1)
        }
        Self.grays.setObject(gray, forKey: image)
        return gray
    }

    /// Purged by iOS on its own when memory runs short.
    private static let grays = NSCache<UIImage, UIImage>()

    static func custom(_ mood: SharedCustomMood) -> MoodArt {
        if let face = mood.face, let image = UIImage(named: "face-\(face)") {
            return MoodArt(image: image, scale: faceScale)
        }
        return flittry(mood.base)
    }
}
