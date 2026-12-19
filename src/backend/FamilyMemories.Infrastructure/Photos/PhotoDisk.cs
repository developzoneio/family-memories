using FamilyMemories.Application.Photos;
using Microsoft.Extensions.Options;

namespace FamilyMemories.Infrastructure.Photos;

public sealed class PhotoDisk(IOptions<PhotoStorageOptions> options) : IPhotoDisk
{
    public long GetFreeBytes()
    {
        return new DriveInfo(options.Value.Folder!).AvailableFreeSpace;
    }
}
