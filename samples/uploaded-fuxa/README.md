# The single uploaded FUXA application

Upload this folder or a ZIP of its files. It uses the maintained FUXA image
prepared by `npm run industrial:build`, configured for CRUCIBLE's Modbus conduit.
CRUCIBLE adds the PLC, network zones, permitted conduits and process dashboard.

This uploaded service is the only FUXA instance. The seven-service deployment
includes two maintained local entry points, one for FUXA and one for the dashboard.
The dashboard reads and writes through this FUXA; verification independently reads
the PLC and compares the uploaded FUXA's live tags. No custom FUXA verification
endpoint or source-code modification is needed.

The FUXA project configures devices/tags rather than a separate graphical HMI
canvas. Use **Open process dashboard** for the process display and pressure/pump
controls. A second HMI canvas is optional for FYP-1.
