# PowerShell script to run the Spring Boot backend
$mvnPath = "$env:USERPROFILE\.gemini\antigravity-ide\scratch\maven\apache-maven-3.9.6\bin\mvn.cmd"
if (!(Test-Path $mvnPath)) {
    Write-Host "Error: Maven not found at $mvnPath." -ForegroundColor Red
    Write-Host "Please ensure Maven setup is complete before running." -ForegroundColor Yellow
    exit 1
}

# Load environment variables from .env file if it exists
if (Test-Path .env) {
    Write-Host "Loading environment variables from .env file..." -ForegroundColor Cyan
    Get-Content .env | ForEach-Object {
        $line = $_.Trim()
        if ($line -and !$line.StartsWith('#') -and $line.Contains('=')) {
            $key, $value = $line.Split('=', 2)
            $key = $key.Trim()
            $value = $value.Trim().Trim('"').Trim("'")
            [System.Environment]::SetEnvironmentVariable($key, $value, [System.EnvironmentVariableTarget]::Process)
        }
    }
}

Write-Host "Compiling and running Spring Boot backend..." -ForegroundColor Green
& $mvnPath spring-boot:run
