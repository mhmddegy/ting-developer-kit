# Compile the editor UI and batch hook as well as the network client on Windows.
param(
    [Parameter(Mandatory)] [string] $Editor,
    [string] $Package = (Join-Path $PSScriptRoot '../unity')
)
$ErrorActionPreference = 'Stop'
$data = Join-Path $Editor 'Data'
$mono = Join-Path $data 'MonoBleedingEdge'
$scratch = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ('ting-unity-' + [guid]::NewGuid().ToString('N')))
try {
    $refs = Get-ChildItem "$data/Managed/UnityEngine/*.dll","$mono/lib/mono/4.8-api/*.dll","$mono/lib/mono/4.8-api/Facades/*.dll" |
        ForEach-Object { '/r:"' + $_.FullName + '"' }
    $refs | Set-Content "$scratch/references.rsp" -Encoding utf8
    'class Harness { static void Main() { Ting.Publisher.Tests.PublisherChecks.Run(); } }' |
        Set-Content "$scratch/Harness.cs" -Encoding ascii
    $sources = (Get-ChildItem "$Package/Editor/*.cs","$Package/Tests/*.cs").FullName
    dotnet --roll-forward Major "$data/DotNetSdkRoslyn/csc.dll" /nologo /warnaserror /nostdlib /target:exe "/out:$scratch/Checks.exe" "@$scratch/references.rsp" '/define:UNITY_EDITOR,UNITY_EDITOR_WIN,UNITY_6000_0_OR_NEWER' @sources "$scratch/Harness.cs"
    if ($LASTEXITCODE) { throw 'Unity editor assembly compilation failed.' }
    & "$mono/bin/mono.exe" "$scratch/Checks.exe"
    if ($LASTEXITCODE) { throw 'Unity editor checks failed.' }
} finally {
    $parent = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd('\','/')
    if ($scratch.Parent.FullName.TrimEnd('\','/') -eq $parent -and $scratch.Name -match '^ting-unity-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $scratch.FullName -Recurse -Force
    }
}
