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

    static func custom(_ mood: SharedCustomMood) -> MoodArt {
        if let face = mood.face, let image = UIImage(named: "face-\(face)") {
            return MoodArt(image: image, scale: faceScale)
        }
        return flittry(mood.base)
    }
}
