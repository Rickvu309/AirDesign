using System.Text.Json;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Validation;

var validator = new OpenXmlValidator(FileFormatVersions.Microsoft365);
foreach (var path in args)
{
    var opened = "ok";
    string[] list = [];
    try
    {
        using var deck = PresentationDocument.Open(path, false);
        list = [.. validator.Validate(deck).Select(Describe)];
    }
    catch (Exception error)
    {
        opened = $"{error.GetType().Name}: {error.Message}";
    }
    Console.WriteLine(JsonSerializer.Serialize(new { file = Path.GetFileName(path), opened, list }));
}

static string Describe(ValidationErrorInfo error) =>
    $"{error.Description} {error.Part?.Uri} {error.Path?.XPath}".Trim();
