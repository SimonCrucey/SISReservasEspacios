FROM mcr.microsoft.com/dotnet/sdk:10.0
WORKDIR /src
COPY backend/SISReservas.Api backend/SISReservas.Api
COPY tests/integracion/PortafolioSqlProbe tests/integracion/PortafolioSqlProbe
RUN dotnet build tests/integracion/PortafolioSqlProbe -c Release -o /probe
ENTRYPOINT ["dotnet", "/probe/PortafolioSqlProbe.dll"]
