using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// The only way to the image library, so that another one can replace it (SPEC-005 plan DEC-501, R-502).
/// </summary>
public interface IPhotoRenderer
{
    /// <exception cref="UnreadablePhotoException">Not a HEIC photo, or damaged or too large.</exception>
    RenderedPhoto RenderLarge(Stream heicPhoto);
}
