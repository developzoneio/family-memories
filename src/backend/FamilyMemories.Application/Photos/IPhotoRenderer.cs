using FamilyMemories.Domain.Photos;

namespace FamilyMemories.Application.Photos;

/// <summary>
/// The only way to the image library, so that another one can replace it (SPEC-005 plan DEC-501, R-502).
/// </summary>
public interface IPhotoRenderer
{
    /// <summary>
    /// Reads the size of a photo from its header only, so that it takes little time and memory. It does not refuse
    /// large sizes: the caller does. Reading a file and not a stream avoids a temporary copy of HEIC photos.
    /// </summary>
    /// <returns>The size as stored, which can be sideways.</returns>
    /// <exception cref="UnreadablePhotoException">Not a photo of this format, or damaged.</exception>
    (long Width, long Height) ReadSize(string filePath, PhotoFormat format);

    /// <exception cref="UnreadablePhotoException">Not a HEIC photo, or damaged or too large.</exception>
    RenderedPhoto RenderLarge(Stream heicPhoto);
}
