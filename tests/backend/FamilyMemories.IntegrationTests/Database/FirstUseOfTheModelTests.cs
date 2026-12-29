using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Internal;

// The model is held between two steps inside Entity Framework, which only its internal types allow
#pragma warning disable EF1001

namespace FamilyMemories.IntegrationTests.Database;

/// <summary>
/// Entity Framework completes its model when it is first used. Two requests just after a start can do so at the same
/// moment, and up to version 10.0.15 one of them could fail (issue #175, dotnet/efcore#39214).
/// </summary>
public sealed class FirstUseOfTheModelTests
{
    [Fact]
    public void GetRelationalModel_WhileAnotherRequestCompletesIt_FindsTheSameModel()
    {
        var model = new ModelUsedByTwo();
        var expected = new RelationalModel(model);
        model.AddRuntimeAnnotation(
            RelationalAnnotationNames.RelationalModelFactory, (Func<IRelationalModel>)(() => expected));

        Assert.Same(expected, model.GetRelationalModel());
        Assert.Same(expected, model.OfTheOther);
    }

    /// <summary>
    /// The other request does all its work right after the first one has seen that the model is not complete.
    /// </summary>
    private sealed class ModelUsedByTwo()
        : RuntimeModel(skipDetectChanges: false, modelId: Guid.NewGuid(), entityTypeCount: 0)
    {
        private bool _isOtherStarted;

        public IRelationalModel? OfTheOther { get; private set; }

        public override Annotation? FindRuntimeAnnotation(string name)
        {
            var found = base.FindRuntimeAnnotation(name);
            if (name == RelationalAnnotationNames.RelationalModel && _isOtherStarted == false)
            {
                _isOtherStarted = true;
                OfTheOther = this.GetRelationalModel();
            }

            return found;
        }
    }
}
