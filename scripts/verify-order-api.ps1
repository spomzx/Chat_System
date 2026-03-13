param(
  [string]$BaseUrl = 'http://localhost:4000',
  [string]$JwtToken,
  [string]$Query = 'TK10001',
  [string]$Username,
  [string]$Password
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Step {
  param(
    [string]$Name,
    [string]$Message
  )
  Write-Host ("[{0}] {1}" -f $Name, $Message)
}

function Get-ErrorResponseBody {
  param([Parameter(Mandatory = $true)]$Exception)

  $response = $Exception.Response
  if ($null -eq $response) {
    return ''
  }

  try {
    $stream = $response.GetResponseStream()
    if ($null -eq $stream) {
      return ''
    }

    $reader = New-Object System.IO.StreamReader($stream)
    $body = $reader.ReadToEnd()
    $reader.Close()
    return $body
  }
  catch {
    return ''
  }
}

function Convert-ToJsonOrThrow {
  param(
    [string]$Raw,
    [string]$StepName
  )

  if ([string]::IsNullOrWhiteSpace($Raw)) {
    throw ("[{0}] JSON parse failed: empty response body" -f $StepName)
  }

  try {
    # Keep array shape for single-item JSON arrays in Windows PowerShell.
    return ,($Raw | ConvertFrom-Json -ErrorAction Stop)
  }
  catch {
    throw ("[{0}] JSON parse failed: {1}" -f $StepName, $_.Exception.Message)
  }
}

function Invoke-ApiJson {
  param(
    [Parameter(Mandatory = $true)][string]$Method,
    [Parameter(Mandatory = $true)][string]$Url,
    [Parameter(Mandatory = $true)][string]$StepName,
    [hashtable]$Headers,
    $Body
  )

  try {
    if ($PSBoundParameters.ContainsKey('Body')) {
      $payload = $Body | ConvertTo-Json -Depth 10
      $response = Invoke-WebRequest -Method $Method -Uri $Url -Headers $Headers -Body $payload -ContentType 'application/json' -UseBasicParsing
    }
    else {
      $response = Invoke-WebRequest -Method $Method -Uri $Url -Headers $Headers -UseBasicParsing
    }

    $statusCode = [int]$response.StatusCode
    $json = Convert-ToJsonOrThrow -Raw $response.Content -StepName $StepName
    return [pscustomobject]@{
      StatusCode = $statusCode
      Json       = $json
      RawContent = $response.Content
    }
  }
  catch [System.Net.WebException] {
    $statusCode = 0
    if ($null -ne $_.Exception.Response -and $null -ne $_.Exception.Response.StatusCode) {
      $statusCode = [int]$_.Exception.Response.StatusCode
    }

    $raw = Get-ErrorResponseBody -Exception $_.Exception
    $json = Convert-ToJsonOrThrow -Raw $raw -StepName $StepName

    return [pscustomobject]@{
      StatusCode = $statusCode
      Json       = $json
      RawContent = $raw
    }
  }
}

function Try-GetPropertyValue {
  param(
    [Parameter(Mandatory = $true)]$Object,
    [Parameter(Mandatory = $true)][string]$PropertyName
  )

  if ($null -eq $Object) {
    return $null
  }

  $prop = $Object.PSObject.Properties[$PropertyName]
  if ($null -eq $prop) {
    return $null
  }

  return $prop.Value
}

function Assert-SuccessStatus {
  param(
    [string]$StepName,
    [int]$StatusCode,
    $Body
  )

  if ($StatusCode -lt 200 -or $StatusCode -ge 300) {
    $bodySummary = ''
    try {
      $bodySummary = ($Body | ConvertTo-Json -Depth 6 -Compress)
    }
    catch {
      $bodySummary = '<cannot serialize response body>'
    }

    throw ("[{0}] request failed: HTTP {1}, body={2}" -f $StepName, $StatusCode, $bodySummary)
  }
}

try {
  $BaseUrl = ($BaseUrl.TrimEnd('/'))

  if ([string]::IsNullOrWhiteSpace($JwtToken)) {
    $JwtToken = $env:ORDER_API_JWT_TOKEN
  }
  if ([string]::IsNullOrWhiteSpace($JwtToken)) {
    $JwtToken = $env:JWT_TOKEN
  }

  if ([string]::IsNullOrWhiteSpace($JwtToken) -and -not [string]::IsNullOrWhiteSpace($Username) -and -not [string]::IsNullOrWhiteSpace($Password)) {
    $loginUrl = "{0}/api/v1/auth/login" -f $BaseUrl
    $loginResp = Invoke-ApiJson -Method 'POST' -Url $loginUrl -StepName 'login' -Body @{
      username = $Username
      password = $Password
    }

    Write-Step -Name 'login' -Message ("status={0}" -f $loginResp.StatusCode)
    Assert-SuccessStatus -StepName 'login' -StatusCode $loginResp.StatusCode -Body $loginResp.Json

    if ($null -eq $loginResp.Json.access_token -or [string]::IsNullOrWhiteSpace([string]$loginResp.Json.access_token)) {
      throw '[login] access_token is missing in login response'
    }

    $JwtToken = [string]$loginResp.Json.access_token
    Write-Step -Name 'login' -Message 'token acquired'
  }

  if ([string]::IsNullOrWhiteSpace($JwtToken)) {
    throw 'token missing: use -JwtToken, or set ORDER_API_JWT_TOKEN/JWT_TOKEN, or provide -Username and -Password for auto-login.'
  }

  $headers = @{
    'Authorization' = "Bearer $JwtToken"
    'Accept'        = 'application/json'
  }

  $searchUrl = "{0}/api/v1/orders/search?query={1}" -f $BaseUrl, [System.Uri]::EscapeDataString($Query)
  $searchResp = Invoke-ApiJson -Method 'GET' -Url $searchUrl -StepName 'search' -Headers $headers
  Write-Step -Name 'search' -Message ("status={0}" -f $searchResp.StatusCode)
  Write-Step -Name 'search' -Message ("rawJson={0}" -f $searchResp.RawContent)
  Assert-SuccessStatus -StepName 'search' -StatusCode $searchResp.StatusCode -Body $searchResp.Json

  $orders = @()
  if ($searchResp.Json -is [System.Array]) {
    $orders = $searchResp.Json
  }
  else {
    $items = Try-GetPropertyValue -Object $searchResp.Json -PropertyName 'items'
    $data = Try-GetPropertyValue -Object $searchResp.Json -PropertyName 'data'
    $id = Try-GetPropertyValue -Object $searchResp.Json -PropertyName 'id'
    $orderNo = Try-GetPropertyValue -Object $searchResp.Json -PropertyName 'orderNumber'

    if ($items -is [System.Array]) {
      $orders = $items
    }
    elseif ($data -is [System.Array]) {
      $orders = $data
    }
    elseif ($null -ne $id -or $null -ne $orderNo) {
      # Some APIs may return a single order object as root.
      $orders = @($searchResp.Json)
    }
  }

  if ($orders -isnot [System.Array]) {
    $orders = @($orders) | Where-Object { $null -ne $_ }
  }

  if ($orders.Count -le 0) {
    throw ("[search] empty result for query={0}" -f $Query)
  }

  if ($orders[0] -isnot [psobject]) {
    throw '[search] unexpected response shape: first order record is invalid'
  }

  $firstOrder = $orders[0]
  $orderId = [string]$firstOrder.id
  $orderNumber = [string]$firstOrder.orderNumber

  if ([string]::IsNullOrWhiteSpace($orderId)) {
    throw '[search] first order is missing id'
  }

  Write-Step -Name 'search' -Message ("orderNumber={0}, id={1}" -f $orderNumber, $orderId)

  $detailUrl = "{0}/api/v1/orders/{1}" -f $BaseUrl, $orderId
  $detailResp = Invoke-ApiJson -Method 'GET' -Url $detailUrl -StepName 'detail' -Headers $headers
  Write-Step -Name 'detail' -Message ("status={0}" -f $detailResp.StatusCode)
  Assert-SuccessStatus -StepName 'detail' -StatusCode $detailResp.StatusCode -Body $detailResp.Json

  $orderDetail = $detailResp.Json
  $orderObj = Try-GetPropertyValue -Object $detailResp.Json -PropertyName 'order'
  if ($null -ne $orderObj) {
    $orderDetail = $orderObj
  }

  $customerName = [string]$orderDetail.customerName
  $customerEmail = [string]$orderDetail.customerEmail
  $orderStatus = [string]$orderDetail.status

  Write-Step -Name 'detail' -Message ("customerName={0}, customerEmail={1}, status={2}" -f $customerName, $customerEmail, $orderStatus)

  $shipmentUrl = "{0}/api/v1/orders/{1}/shipment" -f $BaseUrl, $orderId
  $shipmentResp = Invoke-ApiJson -Method 'GET' -Url $shipmentUrl -StepName 'shipment' -Headers $headers
  Write-Step -Name 'shipment' -Message ("status={0}" -f $shipmentResp.StatusCode)
  Assert-SuccessStatus -StepName 'shipment' -StatusCode $shipmentResp.StatusCode -Body $shipmentResp.Json

  $shipment = $shipmentResp.Json
  $shipmentObj = Try-GetPropertyValue -Object $shipmentResp.Json -PropertyName 'shipment'
  if ($null -ne $shipmentObj) {
    $shipment = $shipmentObj
  }

  $carrier = [string]$shipment.carrier
  $trackingNumber = [string]$shipment.trackingNumber
  $shipmentStatus = [string]$shipment.status

  Write-Step -Name 'shipment' -Message ("carrier={0}, trackingNumber={1}, status={2}" -f $carrier, $trackingNumber, $shipmentStatus)

  Write-Host '[summary] PASS'
  exit 0
}
catch {
  Write-Host ("[summary] FAIL: {0}" -f $_.Exception.Message)
  exit 1
}
