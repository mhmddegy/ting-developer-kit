using UnrealBuildTool;

public class TingPublisher : ModuleRules
{
    public TingPublisher(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = ModuleRules.PCHUsageMode.UseExplicitOrSharedPCHs;

        AddEngineThirdPartyPrivateStaticDependencies(Target, "OpenSSL");
        if (Target.Platform == UnrealTargetPlatform.Mac) PublicSystemLibraries.Add("curl");
        // Installed editors can omit curl's private dependencies when linking a project plugin.
        else AddEngineThirdPartyPrivateStaticDependencies(Target, "libcurl", "nghttp2", "zlib");
        PublicDependencyModuleNames.AddRange(
            new string[]
            {
                "Core",
                "CoreUObject",
                "Engine",
                "DeveloperSettings"
            }
        );

        PrivateDependencyModuleNames.AddRange(
            new string[]
            {
                "Slate",
                "SlateCore",
                "InputCore",
                "Json",
                "JsonUtilities",
                "ToolMenus",
                "DesktopPlatform",
                "EditorStyle",
                "WorkspaceMenuStructure",
                "Projects"
            }
        );
    }
}
